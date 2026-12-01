use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Instant;

use axum::extract::DefaultBodyLimit;
use axum::extract::{Path, State};
use axum::http::{header, Request, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use engine::br::subtree_values;
use engine::cards::{card_to_string, parse_card, Card};
use engine::cfr::{DcfrParams, Solver, StorageMode};
use engine::config::SolveConfig;
use engine::game::{Game, NodeInfo};
use engine::nlhe::NlheGame;
use engine::tree::{ActionLabel, NodeKind, Terminal, NO_CHILD};
use rand::rngs::StdRng;
use rand::{Rng, SeedableRng};
use serde::{Deserialize, Serialize};
use tokio::sync::{Mutex, Semaphore};

const DEFAULT_ESTIMATED_PEAK_LIMIT: usize = 3 * 1024 * 1024 * 1024;

#[derive(Clone)]
struct AppState {
    solve_gate: Arc<Semaphore>,
    estimated_peak_limit: usize,
    service_token: Option<Arc<str>>,
    jobs: Arc<Mutex<HashMap<String, JobStatus>>>,
    sessions: Arc<Mutex<HashMap<String, Arc<Mutex<TrainingSession>>>>>,
}

#[derive(Deserialize)]
struct ConfigRequest {
    config_toml: String,
}

#[derive(Deserialize)]
struct SolveRequest {
    config_toml: String,
    hero_player: u8,
    oop_cards: [String; 2],
    ip_cards: [String; 2],
    seed: Option<u64>,
}

#[derive(Deserialize)]
struct BatchSolveRequest {
    config_toml: String,
    samples: Vec<BatchSolveSample>,
}

#[derive(Clone, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum GuidedEvent {
    Decision { player: u8, selected: usize },
    Deal { card: String },
}

#[derive(Deserialize)]
struct BatchSolveSample {
    hero_player: u8,
    oop_cards: [String; 2],
    ip_cards: [String; 2],
    seed: Option<u64>,
    line: Option<Vec<GuidedEvent>>,
}

#[derive(Serialize)]
struct BatchHandResult {
    events: Vec<TrainingEvent>,
    error: Option<String>,
}

#[derive(Serialize)]
struct BatchSolveResponse {
    iterations: u64,
    exploitability_pct_of_pot: Option<f32>,
    payoff_unit: &'static str,
    solve_seconds: f64,
    preflight: PreflightResponse,
    hands: Vec<BatchHandResult>,
}

#[derive(Deserialize)]
struct ActionRequest {
    action: usize,
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    engine: &'static str,
}

#[derive(Clone, Serialize)]
struct PreflightResponse {
    nodes: NodeCountsResponse,
    boards: usize,
    root_combos: [usize; 2],
    strategy_entries: usize,
    solver_storage_bytes: usize,
    chance_map_bytes: usize,
    estimated_peak_bytes: usize,
}

#[derive(Clone, Serialize)]
struct NodeCountsResponse {
    decision: usize,
    chance: usize,
    fold: usize,
    showdown: usize,
    total: usize,
}

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum TrainingEvent {
    Decision {
        street: String,
        board: Vec<String>,
        pot: f64,
        stacks: [f64; 2],
        player: u8,
        combo: String,
        actions: Vec<TrainingAction>,
        frequencies: Vec<f32>,
        expected: usize,
        #[serde(skip_serializing_if = "Option::is_none")]
        action_evs: Option<Vec<f64>>,
        selected: usize,
    },
    Deal {
        street: String,
        card: String,
        board: Vec<String>,
    },
    Terminal {
        result: TrainingResult,
    },
}

#[derive(Clone, Serialize)]
struct TrainingAction {
    kind: &'static str,
    amount_to: Option<f64>,
}

#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum TrainingResult {
    Fold { folder: u8, pot: f64 },
    Showdown { pot: f64 },
}

#[derive(Clone, Serialize)]
struct SolveResponse {
    session_id: String,
    initial_step: SessionStep,
    iterations: u64,
    exploitability_pct_of_pot: Option<f32>,
    payoff_unit: &'static str,
    solve_seconds: f64,
    preflight: PreflightResponse,
}

#[derive(Clone, Serialize)]
struct SessionStep {
    events: Vec<TrainingEvent>,
    decision: Option<TrainingDecision>,
    terminal: Option<TrainingResult>,
}

#[derive(Clone, Serialize)]
struct TrainingDecision {
    street: String,
    board: Vec<String>,
    pot: f64,
    stacks: [f64; 2],
    player: u8,
    combo: String,
    actions: Vec<TrainingAction>,
    frequencies: Vec<f32>,
    expected: usize,
    action_evs: Option<Vec<f64>>,
}

// A tree node fixes the complete public history. Keep the opponent reach as a
// guard as well, so different profiles can never silently share cached values.
struct CachedNodeEvs {
    opponent_reach: Vec<f32>,
    by_combo: Vec<Option<Vec<f64>>>,
}
type ActionEvCache = HashMap<(u32, u8), CachedNodeEvs>;

struct TrainingSession {
    solver: Solver<NlheGame>,
    hero_player: u8,
    private_cards: [[Card; 2]; 2],
    opponent_reach: Vec<f32>,
    action_ev_cache: ActionEvCache,
    guided_line: Option<Vec<GuidedEvent>>,
    guided_index: usize,
    node: u32,
    rng: StdRng,
    expires_at: std::time::Instant,
}

struct SolvedSession {
    session: TrainingSession,
    iterations: u64,
    exploitability_pct_of_pot: Option<f32>,
    payoff_unit: &'static str,
    solve_seconds: f64,
    preflight: PreflightResponse,
}

#[derive(Clone, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
enum JobStatus {
    Queued,
    Running,
    Succeeded { result: SolveResponse },
    Failed { error: String },
}

#[derive(Serialize)]
struct JobResponse {
    job_id: String,
    #[serde(flatten)]
    status: JobStatus,
}

async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        engine: "postflop-dcfr-rust",
    })
}

async fn preflight(
    Json(request): Json<ConfigRequest>,
) -> Result<Json<PreflightResponse>, ApiError> {
    let config = SolveConfig::from_toml_str(&request.config_toml).map_err(ApiError::bad_request)?;
    let summary = tokio::task::spawn_blocking(move || preflight_config(&config))
        .await
        .map_err(ApiError::internal)??;
    Ok(Json(summary))
}

async fn solve_batch(
    State(state): State<AppState>,
    Json(request): Json<BatchSolveRequest>,
) -> Result<Json<BatchSolveResponse>, ApiError> {
    if !state.sessions.lock().await.is_empty() {
        return Err(ApiError::service_unavailable(
            "Finish or close the current solver hand before starting an offline batch.",
        ));
    }
    let permit = state
        .solve_gate
        .clone()
        .acquire_owned()
        .await
        .map_err(ApiError::internal)?;
    let estimated_peak_limit = state.estimated_peak_limit;
    let response = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        solve_batch_request(request, estimated_peak_limit)
    })
    .await
    .map_err(ApiError::internal)??;

    Ok(Json(response))
}

async fn create_job(
    State(state): State<AppState>,
    Json(request): Json<SolveRequest>,
) -> Result<(StatusCode, Json<JobResponse>), ApiError> {
    if request.hero_player > 1 {
        return Err(ApiError::bad_request(
            "hero_player must be 0 (OOP) or 1 (IP)",
        ));
    }
    SolveConfig::from_toml_str(&request.config_toml).map_err(ApiError::bad_request)?;
    parse_private_cards(&request)?;

    let job_id = uuid::Uuid::new_v4().to_string();
    {
        {
            let mut sessions = state.sessions.lock().await;
            sessions.retain(|_, session| {
                session
                    .try_lock()
                    .map_or(true, |session| session.expires_at > Instant::now())
            });
            if !sessions.is_empty() {
                return Err(ApiError::service_unavailable(
                    "Another MTT hand is still using the solver memory. Finish or close that hand first.",
                ));
            }
        }
        let mut jobs = state.jobs.lock().await;
        if jobs
            .values()
            .any(|status| matches!(status, JobStatus::Queued | JobStatus::Running))
        {
            return Err(ApiError::service_unavailable(
                "The solver is already calculating a hand. Please wait for it to finish.",
            ));
        }
        if jobs.len() >= 32 {
            jobs.retain(|_, status| matches!(status, JobStatus::Queued | JobStatus::Running));
        }
        if jobs.len() >= 32 {
            return Err(ApiError::service_unavailable(
                "The solver queue is full. Try again after a current job finishes.",
            ));
        }
        jobs.insert(job_id.clone(), JobStatus::Queued);
    }

    let worker_state = state.clone();
    let worker_id = job_id.clone();
    tokio::spawn(async move {
        let permit = match worker_state.solve_gate.clone().acquire_owned().await {
            Ok(permit) => permit,
            Err(error) => {
                set_job_status(
                    &worker_state,
                    &worker_id,
                    JobStatus::Failed {
                        error: error.to_string(),
                    },
                )
                .await;
                return;
            }
        };
        set_job_status(&worker_state, &worker_id, JobStatus::Running).await;
        let estimated_peak_limit = worker_state.estimated_peak_limit;
        let result = tokio::task::spawn_blocking(move || {
            let _permit = permit;
            solve_request(request, estimated_peak_limit)
        })
        .await
        .map_err(|error| error.to_string())
        .and_then(|result| result.map_err(|error| error.message));

        let status = match result {
            Ok(mut solved) => {
                let initial_step =
                    advance_to_hero_or_terminal(&mut solved.session).map_err(|error| error.message);
                match initial_step {
                    Ok(initial_step) => {
                        let keep_session = initial_step.terminal.is_none();
                        let response = SolveResponse {
                            session_id: worker_id.clone(),
                            initial_step,
                            iterations: solved.iterations,
                            exploitability_pct_of_pot: solved.exploitability_pct_of_pot,
                            payoff_unit: solved.payoff_unit,
                            solve_seconds: solved.solve_seconds,
                            preflight: solved.preflight,
                        };
                        if keep_session {
                            worker_state
                                .sessions
                                .lock()
                                .await
                                .insert(worker_id.clone(), Arc::new(Mutex::new(solved.session)));
                        }
                        JobStatus::Succeeded { result: response }
                    }
                    Err(error) => JobStatus::Failed { error },
                }
            }
            Err(error) => JobStatus::Failed { error },
        };
        set_job_status(&worker_state, &worker_id, status).await;
    });

    Ok((
        StatusCode::ACCEPTED,
        Json(JobResponse {
            job_id,
            status: JobStatus::Queued,
        }),
    ))
}

async fn take_session(
    State(state): State<AppState>,
    Path(session_id): Path<String>,
    Json(request): Json<ActionRequest>,
) -> Result<Json<SessionStep>, ApiError> {
    let session = state
        .sessions
        .lock()
        .await
        .get(&session_id)
        .cloned()
        .ok_or_else(|| ApiError::not_found("Solver session expired or was closed"))?;
    let mut session = session.lock().await;
    if session.expires_at <= Instant::now() {
        drop(session);
        state.sessions.lock().await.remove(&session_id);
        return Err(ApiError::not_found(
            "Solver session expired; start another hand",
        ));
    }
    session.expires_at = Instant::now() + std::time::Duration::from_secs(30 * 60);
    let response = apply_hero_action(&mut session, request.action, None)?;
    let finished = response.terminal.is_some();
    drop(session);
    if finished {
        state.sessions.lock().await.remove(&session_id);
    }
    Ok(Json(response))
}

async fn close_session(
    State(state): State<AppState>,
    Path(session_id): Path<String>,
) -> StatusCode {
    if state.sessions.lock().await.remove(&session_id).is_some() {
        StatusCode::NO_CONTENT
    } else {
        StatusCode::NOT_FOUND
    }
}

async fn get_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> Result<Json<JobResponse>, ApiError> {
    let jobs = state.jobs.lock().await;
    let status = jobs
        .get(&job_id)
        .cloned()
        .ok_or_else(|| ApiError::not_found("Solver job not found"))?;
    Ok(Json(JobResponse { job_id, status }))
}

async fn set_job_status(state: &AppState, job_id: &str, status: JobStatus) {
    if let Some(job) = state.jobs.lock().await.get_mut(job_id) {
        *job = status;
    }
}

async fn require_token(
    State(state): State<AppState>,
    request: Request<axum::body::Body>,
    next: Next,
) -> Response {
    if let Some(token) = state.service_token {
        let expected = format!("Bearer {token}");
        let matches = request
            .headers()
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .is_some_and(|value| value == expected);
        if !matches {
            return StatusCode::UNAUTHORIZED.into_response();
        }
    }
    next.run(request).await
}

fn preflight_config(config: &SolveConfig) -> Result<PreflightResponse, ApiError> {
    let game = NlheGame::new(config).map_err(ApiError::bad_request)?;
    Ok(preflight_game(&game, solver_storage_mode()))
}

fn solve_request(
    request: SolveRequest,
    estimated_peak_limit: usize,
) -> Result<SolvedSession, ApiError> {
    let config = SolveConfig::from_toml_str(&request.config_toml).map_err(ApiError::bad_request)?;
    let (oop_cards, ip_cards) = parse_private_cards(&request)?;
    let game = NlheGame::new(&config).map_err(ApiError::bad_request)?;
    let storage_mode = solver_storage_mode();
    let preflight = preflight_game(&game, storage_mode);

    if preflight.estimated_peak_bytes > estimated_peak_limit {
        return Err(ApiError::payload_too_large(format!(
            "Estimated peak memory is {} MiB; service limit is {} MiB. Reduce the solve tree or run it on a larger machine.",
            preflight.estimated_peak_bytes / (1024 * 1024),
            estimated_peak_limit / (1024 * 1024),
        )));
    }

    let params = DcfrParams::from_config(&config);
    let max_iterations = config.max_iterations;
    let target = config.target_exploitability;
    // The upstream engine has a debug assertion that treats each player's
    // absolute best-response EV as a non-negative gain. That is false for some
    // narrow ranges even though the summed zero-sum exploitability is valid.
    // Measure convergence in optimized builds; keep debug tests focused on the
    // actual solve path without triggering that upstream assertion.
    let report_interval = std::env::var("SOLVER_REPORT_EVERY").ok()
        .and_then(|value| value.parse::<u64>().ok()).filter(|value| *value > 0).unwrap_or(50);
    let report_every = if cfg!(debug_assertions) {
        0
    } else {
        max_iterations.clamp(1, report_interval)
    };
    let started = Instant::now();
    let mut solver = Solver::new_with_storage(game, storage_mode);
    let mut iterations = 0u64;
    let mut measured_pct = None;

    if report_every == 0 {
        solver.run(max_iterations, &params, 0, |_, _, _| {});
        iterations = max_iterations;
    } else {
        while iterations < max_iterations {
            let count = report_every.min(max_iterations - iterations);
            solver.run(count, &params, count, |_, _, pct| measured_pct = Some(pct));
            iterations += count;
            if measured_pct.is_some_and(|pct| pct as f64 <= target) {
                break;
            }
        }
    }

    let opponent_reach = solver.game().root_weights(1 - request.hero_player).to_vec();
    let session = TrainingSession {
        node: solver.game().tree().root(),
        solver,
        hero_player: request.hero_player,
        private_cards: [oop_cards, ip_cards],
        opponent_reach,
        action_ev_cache: HashMap::new(),
        guided_line: None,
        guided_index: 0,
        rng: StdRng::seed_from_u64(request.seed.unwrap_or_else(rand::random)),
        expires_at: Instant::now() + std::time::Duration::from_secs(30 * 60),
    };

    Ok(SolvedSession {
        session,
        iterations,
        exploitability_pct_of_pot: measured_pct,
        payoff_unit: if config.tournament.is_some() {
            "cste"
        } else {
            "chips"
        },
        solve_seconds: started.elapsed().as_secs_f64(),
        preflight,
    })
}

/// Solves one public MTT spot, then reuses its strategy tree for many private
/// card deals. The stored result contains only the sampled lines, not the full
/// solver tree, which keeps an offline hand pack small.
fn solve_batch_request(
    request: BatchSolveRequest,
    estimated_peak_limit: usize,
) -> Result<BatchSolveResponse, ApiError> {
    const MAX_BATCH_SAMPLES: usize = 1000;

    if request.samples.is_empty() || request.samples.len() > MAX_BATCH_SAMPLES {
        return Err(ApiError::bad_request(format!(
            "samples must contain between 1 and {MAX_BATCH_SAMPLES} hands"
        )));
    }

    let first = &request.samples[0];
    let solved = solve_request(
        SolveRequest {
            config_toml: request.config_toml.clone(),
            hero_player: first.hero_player,
            oop_cards: first.oop_cards.clone(),
            ip_cards: first.ip_cards.clone(),
            seed: first.seed,
        },
        estimated_peak_limit,
    )?;

    let iterations = solved.iterations;
    let exploitability_pct_of_pot = solved.exploitability_pct_of_pot;
    let payoff_unit = solved.payoff_unit;
    let solve_seconds = solved.solve_seconds;
    let preflight = solved.preflight;
    let mut session = solved.session;
    let root = session.solver.game().tree().root();
    let mut hands = Vec::with_capacity(request.samples.len());

    for sample in request.samples {
        if sample.hero_player > 1 {
            hands.push(BatchHandResult {
                events: Vec::new(),
                error: Some("hero_player must be 0 (OOP) or 1 (IP)".to_string()),
            });
            continue;
        }

        let sample_request = SolveRequest {
            config_toml: String::new(),
            hero_player: sample.hero_player,
            oop_cards: sample.oop_cards,
            ip_cards: sample.ip_cards,
            seed: sample.seed,
        };
        let private_cards = match parse_private_cards(&sample_request) {
            Ok(cards) => cards,
            Err(error) => {
                hands.push(BatchHandResult {
                    events: Vec::new(),
                    error: Some(error.message),
                });
                continue;
            }
        };

        session.node = root;
        session.hero_player = sample.hero_player;
        session.private_cards = [private_cards.0, private_cards.1];
        session.opponent_reach = session.solver.game().root_weights(1 - sample.hero_player).to_vec();
        session.guided_line = sample.line;
        session.guided_index = 0;
        session.rng = StdRng::seed_from_u64(sample.seed.unwrap_or_else(rand::random));
        session.expires_at = Instant::now() + std::time::Duration::from_secs(30 * 60);

        match expected_solver_line(&mut session) {
            Ok(events) => hands.push(BatchHandResult {
                events,
                error: None,
            }),
            Err(error) => hands.push(BatchHandResult {
                events: Vec::new(),
                error: Some(error.message),
            }),
        }
    }

    Ok(BatchSolveResponse {
        iterations,
        exploitability_pct_of_pot,
        payoff_unit,
        solve_seconds,
        preflight,
        hands,
    })
}

/// Records the solver's preferred line through the solved tree for one deal.
/// Hero deviations are graded by the saved node frequencies at playback time;
/// the episode then follows this recorded continuation, like the current Cash
/// Full Hands trainer.
fn expected_solver_line(session: &mut TrainingSession) -> Result<Vec<TrainingEvent>, ApiError> {
    let mut step = advance_to_hero_or_terminal(session)?;
    let mut events = Vec::new();

    for _ in 0..64 {
        events.extend(step.events);

        if step.terminal.is_some() {
            return Ok(events);
        }

        let decision = step.decision.ok_or_else(|| {
            ApiError::internal("Solver line ended without a decision or terminal result")
        })?;
        let selected = match next_guided_event(&session.guided_line, &mut session.guided_index)? {
            Some(GuidedEvent::Decision { player, selected }) if player == session.hero_player => selected,
            Some(_) => return Err(ApiError::bad_request("Guided line expected another event type at a hero decision")),
            None => decision.expected,
        };
        step = apply_hero_action(session, selected, Some(decision))?;
    }

    Err(ApiError::internal(
        "Solver line exceeded the 64-decision batch limit",
    ))
}

fn solver_storage_mode() -> StorageMode {
    match std::env::var("SOLVER_STORAGE_MODE") {
        Ok(mode) if mode.eq_ignore_ascii_case("i16") => StorageMode::I16,
        _ => StorageMode::F32,
    }
}

fn preflight_game(game: &NlheGame, storage_mode: StorageMode) -> PreflightResponse {
    let counts = game.tree().counts();
    let mut strategy_entries = 0usize;

    for (id, node) in game.tree().nodes().iter().enumerate() {
        if let NodeKind::Decision { player, actions } = &node.kind {
            strategy_entries += actions.len() * game.combo_count(id as u32, *player);
        }
    }

    let solver_storage_bytes = match storage_mode {
        StorageMode::F32 => strategy_entries.saturating_mul(2 * size_of::<f32>()),
        StorageMode::I16 => strategy_entries
            .saturating_mul(2 * size_of::<i16>())
            .saturating_add(counts.decision.saturating_mul(2 * size_of::<f32>())),
    };
    let chance_map_bytes = game.chance_map_bytes();
    let estimated_peak_bytes = solver_storage_bytes
        .saturating_mul(2)
        .saturating_add(chance_map_bytes)
        .saturating_add(256 * 1024 * 1024);

    PreflightResponse {
        nodes: NodeCountsResponse {
            decision: counts.decision,
            chance: counts.chance,
            fold: counts.fold,
            showdown: counts.showdown,
            total: counts.total,
        },
        boards: game.num_boards(),
        root_combos: [game.combo_count(0, 0), game.combo_count(0, 1)],
        strategy_entries,
        solver_storage_bytes,
        chance_map_bytes,
        estimated_peak_bytes,
    }
}

fn parse_private_cards(request: &SolveRequest) -> Result<([Card; 2], [Card; 2]), ApiError> {
    let parse_pair = |pair: &[String; 2]| -> Result<[Card; 2], ApiError> {
        let cards = [
            parse_card(&pair[0]).map_err(ApiError::bad_request)?,
            parse_card(&pair[1]).map_err(ApiError::bad_request)?,
        ];
        if cards[0] == cards[1] {
            return Err(ApiError::bad_request("A private hand cannot repeat a card"));
        }
        Ok(cards)
    };

    let oop = parse_pair(&request.oop_cards)?;
    let ip = parse_pair(&request.ip_cards)?;
    let mut dealt = oop.into_iter().chain(ip);
    let unique: std::collections::HashSet<Card> = dealt.by_ref().collect();
    if unique.len() != 4 {
        return Err(ApiError::bad_request(
            "The players' hole cards must be distinct",
        ));
    }

    Ok((oop, ip))
}

fn advance_to_hero_or_terminal(session: &mut TrainingSession) -> Result<SessionStep, ApiError> {
    let game = session.solver.game();
    let tree = game.tree();
    let mut events = Vec::new();

    for _ in 0..tree.len().saturating_mul(3).max(1) {
        let node = session.node;
        match &tree.node(node).kind {
            NodeKind::Decision { player, actions } => {
                let cards = session.private_cards[*player as usize];
                let wanted_combo = engine::range::combo_index(cards[0], cards[1]) as u32;
                let combo_slot = game
                    .combo_indices(node, *player)
                    .iter()
                    .position(|&combo| combo == wanted_combo)
                    .ok_or_else(|| {
                        ApiError::bad_request(format!(
                            "The {:?} hand is outside the configured range on this line",
                            ["OOP", "IP"][*player as usize],
                        ))
                    })?;

                let combo_count = game.combo_count(node, *player);
                let average = session.solver.average_strategy(node);
                let frequencies: Vec<f32> = (0..actions.len())
                    .map(|action| average[action * combo_count + combo_slot])
                    .collect();
                let expected = argmax(&frequencies);
                let raw = tree.node(node);
                let action_evs = if *player == session.hero_player {
                    let children: Vec<u32> = actions.iter().map(|action| action.child).collect();
                    action_ev_by_action(&session.solver, node, *player, &session.opponent_reach, combo_slot, &children, &mut session.action_ev_cache)
                } else { None };
                let decision = TrainingDecision {
                    street: format!("{:?}", raw.street).to_ascii_lowercase(),
                    board: game
                        .board_at(node)
                        .iter()
                        .map(|&card| card_to_string(card))
                        .collect(),
                    pot: raw.pot,
                    stacks: raw.stacks,
                    player: *player,
                    combo: format!("{}{}", card_to_string(cards[0]), card_to_string(cards[1])),
                    actions: actions
                        .iter()
                        .map(|action| training_action(action.label))
                        .collect(),
                    frequencies: frequencies.clone(),
                    expected,
                    action_evs: action_evs.clone(),
                };

                if *player == session.hero_player {
                    return Ok(SessionStep {
                        events,
                        decision: Some(decision),
                        terminal: None,
                    });
                }

                let selected = match next_guided_event(&session.guided_line, &mut session.guided_index)? {
                    Some(GuidedEvent::Decision { player: guided_player, selected }) if guided_player == *player => selected,
                    Some(_) => return Err(ApiError::bad_request("Guided line expected another event type at an opponent decision")),
                    None => sample(&frequencies, &mut session.rng),
                };
                if selected >= actions.len() {
                    return Err(ApiError::bad_request("Guided action index is out of range"));
                }
                let opponent_combo_count = game.combo_count(node, *player);
                for (combo, reach) in session.opponent_reach.iter_mut().enumerate() {
                    *reach *= average[selected * opponent_combo_count + combo];
                }
                events.push(TrainingEvent::Decision {
                    street: decision.street,
                    board: decision.board,
                    pot: decision.pot,
                    stacks: decision.stacks,
                    player: decision.player,
                    combo: decision.combo,
                    actions: decision.actions,
                    frequencies: decision.frequencies,
                    expected: decision.expected,
                    action_evs: decision.action_evs,
                    selected,
                });
                session.node = actions[selected].child;
            }
            NodeKind::Chance {
                street,
                child_for_card,
            } => {
                let board_mask = engine::cards::mask_of(game.board_at(node));
                let hand_mask = engine::cards::mask_of(&[
                    session.private_cards[0][0],
                    session.private_cards[0][1],
                    session.private_cards[1][0],
                    session.private_cards[1][1],
                ]);
                let candidates: Vec<(usize, u32)> = child_for_card
                    .iter()
                    .enumerate()
                    .filter_map(|(card, &child)| {
                        if child == NO_CHILD {
                            return None;
                        }
                        let card = card as Card;
                        if (hand_mask | board_mask) & engine::cards::card_mask(card) != 0 {
                            return None;
                        }
                        Some((card as usize, child))
                    })
                    .collect();
                if candidates.is_empty() {
                    return Err(ApiError::internal(
                        "The solver tree has no valid chance card",
                    ));
                }
                let (card, child) = match next_guided_event(&session.guided_line, &mut session.guided_index)? {
                    Some(GuidedEvent::Deal { card }) => {
                        let wanted = parse_card(&card).map_err(ApiError::bad_request)? as usize;
                        candidates.iter().copied().find(|(candidate, _)| *candidate == wanted)
                            .ok_or_else(|| ApiError::bad_request("Guided turn card is not available at this node"))?
                    }
                    Some(_) => return Err(ApiError::bad_request("Guided line expected another event type at a chance node")),
                    None => {
                        let index = random_index(candidates.len(), &mut session.rng);
                        candidates[index]
                    }
                };
                let NodeInfo::Chance { num_outcomes } = game.node(node) else {
                    return Err(ApiError::internal("Chance node metadata is unavailable"));
                };
                let edge = (0..num_outcomes)
                    .map(|outcome| game.chance_outcome(node, outcome))
                    .find(|edge| edge.child == child)
                    .ok_or_else(|| ApiError::internal("Chance edge was not found"))?;
                let opponent = (1 - session.hero_player) as usize;
                let map = edge.parent_of_child[opponent];
                let next_reach: Vec<f32> = map.iter()
                    .map(|&parent| session.opponent_reach[parent as usize] * edge.weight)
                    .collect();
                session.opponent_reach = next_reach;
                session.node = child;
                events.push(TrainingEvent::Deal {
                    street: format!("{street:?}").to_ascii_lowercase(),
                    card: card_to_string(card as Card),
                    board: game
                        .board_at(node)
                        .iter()
                        .map(|&card| card_to_string(card))
                        .collect(),
                });
            }
            NodeKind::Terminal(terminal) => {
                let result = match terminal {
                    Terminal::Fold { folder, pot } => TrainingResult::Fold {
                        folder: *folder,
                        pot: *pot,
                    },
                    Terminal::Showdown { pot } => TrainingResult::Showdown { pot: *pot },
                };
                events.push(TrainingEvent::Terminal {
                    result: result.clone(),
                });
                return Ok(SessionStep {
                    events,
                    decision: None,
                    terminal: Some(result.clone()),
                });
            }
        }
    }

    Err(ApiError::internal(
        "Solver line exceeded the tree traversal limit",
    ))
}

fn apply_hero_action(
    session: &mut TrainingSession,
    selected: usize,
    cached_decision: Option<TrainingDecision>,
) -> Result<SessionStep, ApiError> {
    let tree = session.solver.game().tree();
    let node = session.node;
    let NodeKind::Decision { player, actions } = &tree.node(node).kind else {
        return Err(ApiError::bad_request(
            "The current solver state is not a decision",
        ));
    };
    if *player != session.hero_player {
        return Err(ApiError::bad_request(
            "It is not the hero's turn in the solver session",
        ));
    }
    let action = actions
        .get(selected)
        .ok_or_else(|| ApiError::bad_request("Action index is out of range"))?;
    // The batch path has just computed this exact decision. Reuse its action EVs
    // instead of walking every remaining subtree a second time.
    let action_event = if let Some(decision) = cached_decision {
        TrainingEvent::Decision {
            street: decision.street,
            board: decision.board,
            pot: decision.pot,
            stacks: decision.stacks,
            player: decision.player,
            combo: decision.combo,
            actions: decision.actions,
            frequencies: decision.frequencies,
            expected: decision.expected,
            action_evs: decision.action_evs,
            selected,
        }
    } else {
        let cards = session.private_cards[*player as usize];
        let wanted_combo = engine::range::combo_index(cards[0], cards[1]) as u32;
        let game = session.solver.game();
        let combo_slot = game
            .combo_indices(node, *player)
            .iter()
            .position(|&combo| combo == wanted_combo)
            .ok_or_else(|| ApiError::bad_request("Hero's hand is not in range at this decision"))?;
        let combo_count = game.combo_count(node, *player);
        let average = session.solver.average_strategy(node);
        let frequencies: Vec<f32> = (0..actions.len())
            .map(|index| average[index * combo_count + combo_slot])
            .collect();
        let children: Vec<u32> = actions.iter().map(|candidate| candidate.child).collect();
        let action_evs = action_ev_by_action(&session.solver, node, *player, &session.opponent_reach, combo_slot, &children, &mut session.action_ev_cache);
        let expected = argmax(&frequencies);
        let raw = tree.node(node);
        TrainingEvent::Decision {
            street: format!("{:?}", raw.street).to_ascii_lowercase(),
            board: game
                .board_at(node)
                .iter()
                .map(|&card| card_to_string(card))
                .collect(),
            pot: raw.pot,
            stacks: raw.stacks,
            player: *player,
            combo: format!("{}{}", card_to_string(cards[0]), card_to_string(cards[1])),
            actions: actions
                .iter()
                .map(|action| training_action(action.label))
                .collect(),
            frequencies,
            expected,
            action_evs,
            selected,
        }
    };
    session.node = action.child;
    let mut step = advance_to_hero_or_terminal(session)?;
    step.events.insert(0, action_event);
    Ok(step)
}

fn next_guided_event(line: &Option<Vec<GuidedEvent>>, index: &mut usize) -> Result<Option<GuidedEvent>, ApiError> {
    let Some(line) = line.as_ref() else {
        return Ok(None);
    };
    let event = line.get(*index).cloned().ok_or_else(|| {
        ApiError::bad_request("Saved line ended before the solver reached its terminal")
    })?;
    *index += 1;
    Ok(Some(event))
}

fn action_ev_by_action(
    solver: &Solver<NlheGame>, node: u32, hero: u8, opponent_reach: &[f32],
    hero_combo_slot: usize, children: &[u32], cache: &mut ActionEvCache,
) -> Option<Vec<f64>> {
    let key = (node, hero);
    if let Some(cached) = cache.get(&key) {
        if cached.opponent_reach == opponent_reach {
            return cached.by_combo.get(hero_combo_slot)?.clone();
        }
    }
    let game = solver.game();
    let compatible_mass = game.compatible_mass(node, hero, opponent_reach);
    let combo_count = game.combo_count(node, hero);
    let profile = solver.average();
    let mut by_combo: Vec<Option<Vec<f64>>> = compatible_mass.iter().map(|mass| {
        (mass.is_finite() && *mass > f32::EPSILON).then(|| Vec::with_capacity(children.len()))
    }).collect();
    // subtree_values already returns all hero combinations. Retain those values
    // for the other deals in this batch instead of evaluating the same tree again.
    for &child in children {
        if game.combo_count(child, hero) != combo_count { return None; }
        let mut values = vec![0.0; combo_count];
        subtree_values(game, child, hero, &profile, opponent_reach, false, &mut values);
        for (slot, value) in values.into_iter().enumerate() {
            let value = value / compatible_mass[slot];
            if !value.is_finite() {
                by_combo[slot] = None;
            } else if let Some(evs) = &mut by_combo[slot] {
                evs.push(value as f64);
            }
        }
    }
    let result = by_combo.get(hero_combo_slot)?.clone();
    // Bound long interactive sessions and oversized batches; eviction changes
    // performance only, never the result.
    if cache.len() >= 4096 { cache.clear(); }
    cache.insert(key, CachedNodeEvs { opponent_reach: opponent_reach.to_vec(), by_combo });
    result
}

fn training_action(label: ActionLabel) -> TrainingAction {
    match label {
        ActionLabel::Fold => TrainingAction {
            kind: "fold",
            amount_to: None,
        },
        ActionLabel::Check => TrainingAction {
            kind: "check",
            amount_to: None,
        },
        ActionLabel::Call => TrainingAction {
            kind: "call",
            amount_to: None,
        },
        ActionLabel::Bet(amount) => TrainingAction {
            kind: "bet",
            amount_to: Some(amount),
        },
        ActionLabel::Raise(amount) => TrainingAction {
            kind: "raise",
            amount_to: Some(amount),
        },
        ActionLabel::AllIn => TrainingAction {
            kind: "allin",
            amount_to: None,
        },
    }
}

fn argmax(values: &[f32]) -> usize {
    values.iter().enumerate().fold(
        0,
        |best, (index, value)| {
            if *value > values[best] {
                index
            } else {
                best
            }
        },
    )
}

fn sample<R: Rng + ?Sized>(values: &[f32], rng: &mut R) -> usize {
    let total: f32 = values.iter().sum();
    if total <= 0.0 {
        return argmax(values);
    }
    let mut choice = rng.gen::<f32>() * total;
    for (index, probability) in values.iter().enumerate() {
        choice -= probability;
        if choice <= 0.0 {
            return index;
        }
    }
    values.len().saturating_sub(1)
}

fn random_index<R: Rng + ?Sized>(length: usize, rng: &mut R) -> usize {
    rng.gen_range(0..length)
}

#[derive(Debug)]
struct ApiError {
    status: StatusCode,
    message: String,
}

impl ApiError {
    fn bad_request(error: impl ToString) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            message: error.to_string(),
        }
    }
    fn payload_too_large(message: impl ToString) -> Self {
        Self {
            status: StatusCode::PAYLOAD_TOO_LARGE,
            message: message.to_string(),
        }
    }
    fn service_unavailable(message: impl ToString) -> Self {
        Self {
            status: StatusCode::SERVICE_UNAVAILABLE,
            message: message.to_string(),
        }
    }
    fn not_found(message: impl ToString) -> Self {
        Self {
            status: StatusCode::NOT_FOUND,
            message: message.to_string(),
        }
    }
    fn internal(error: impl ToString) -> Self {
        Self {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            message: error.to_string(),
        }
    }
}

impl axum::response::IntoResponse for ApiError {
    fn into_response(self) -> axum::response::Response {
        (
            self.status,
            Json(serde_json::json!({ "error": self.message })),
        )
            .into_response()
    }
}

#[tokio::main]
async fn main() {
    let address: SocketAddr = std::env::var("SOLVER_SERVICE_BIND")
        .unwrap_or_else(|_| "127.0.0.1:8787".to_string())
        .parse()
        .expect("SOLVER_SERVICE_BIND must be a socket address");
    let estimated_peak_limit = std::env::var("SOLVER_MAX_ESTIMATED_PEAK_MB")
        .ok()
        .and_then(|value| value.parse::<usize>().ok())
        .map(|mb| mb * 1024 * 1024)
        .unwrap_or(DEFAULT_ESTIMATED_PEAK_LIMIT);
    let service_token = std::env::var("SOLVER_SERVICE_TOKEN")
        .ok()
        .filter(|token| !token.is_empty());
    if !address.ip().is_loopback() && service_token.is_none() {
        panic!("SOLVER_SERVICE_TOKEN is required when binding outside localhost");
    }
    let state = AppState {
        solve_gate: Arc::new(Semaphore::new(1)),
        estimated_peak_limit,
        service_token: service_token.map(Arc::<str>::from),
        jobs: Arc::new(Mutex::new(HashMap::new())),
        sessions: Arc::new(Mutex::new(HashMap::new())),
    };
    let protected = Router::new()
        .route("/preflight", post(preflight))
        .route("/batch", post(solve_batch))
        .route("/jobs", post(create_job))
        .route("/jobs/{job_id}", get(get_job))
        .route("/sessions/{session_id}/action", post(take_session))
        .route("/sessions/{session_id}", delete(close_session))
        .route_layer(middleware::from_fn_with_state(state.clone(), require_token));
    let app = Router::new()
        .route("/health", get(health))
        .merge(protected)
        .layer(DefaultBodyLimit::max(4 * 1024 * 1024))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind(address)
        .await
        .expect("Could not bind solver service address");
    println!("Konor MTT solver service listening at http://{address}");
    axum::serve(listener, app)
        .await
        .expect("Solver service failed");
}

#[cfg(test)]
mod tests {
    use super::*;

    const RIVER_CONFIG: &str = r#"
board = "Qs Jh 2h 3c 4d"
oop_range = "AsAc"
ip_range = "KsKc"
effective_stack = 10.0
starting_pot = 2.0
allin_threshold = 67.0
raise_cap = 0
max_iterations = 2
target_exploitability = 0.5

[sizings.oop.river]
bet = { percents = [50.0], allin = false }

[sizings.ip.river]
bet = { percents = [50.0], allin = false }
"#;

    #[test]
    fn preflight_builds_a_small_mtt_compatible_river_tree() {
        let config = SolveConfig::from_toml_str(RIVER_CONFIG).unwrap();
        let summary = preflight_config(&config).unwrap();

        assert!(summary.nodes.total > 1);
        assert!(summary.strategy_entries > 0);
        assert!(summary.estimated_peak_bytes > summary.solver_storage_bytes);
    }

    #[test]
    fn solver_session_prompts_hero_then_continues_after_the_selected_action() {
        let mut response = solve_request(
            SolveRequest {
                config_toml: RIVER_CONFIG.to_string(),
                hero_player: 0,
                oop_cards: ["As".to_string(), "Ac".to_string()],
                ip_cards: ["Ks".to_string(), "Kc".to_string()],
                seed: Some(7),
            },
            512 * 1024 * 1024,
        )
        .unwrap();

        assert!(response.iterations > 0);
        assert!(response.exploitability_pct_of_pot.is_none());
        let step = advance_to_hero_or_terminal(&mut response.session).unwrap();
        assert_eq!(
            step.decision.as_ref().map(|decision| decision.player),
            Some(0)
        );
        let selected = step.decision.as_ref().unwrap().expected;
        let continued = apply_hero_action(&mut response.session, selected, None).unwrap();
        assert!(continued.events.iter().any(|event| matches!(event,
            TrainingEvent::Decision { player: 0, selected: action, .. } if *action == selected
        )));
        assert!(continued.terminal.is_some());
    }

    #[test]
    fn batch_solver_reuses_one_tree_for_multiple_deals() {
        let response = solve_batch_request(
            BatchSolveRequest {
                config_toml: RIVER_CONFIG.to_string(),
                samples: vec![
                    BatchSolveSample {
                        hero_player: 0,
                        oop_cards: ["As".to_string(), "Ac".to_string()],
                        ip_cards: ["Ks".to_string(), "Kc".to_string()],
                        seed: Some(7),
                        line: None,
                    },
                    BatchSolveSample {
                        hero_player: 1,
                        oop_cards: ["As".to_string(), "Ac".to_string()],
                        ip_cards: ["Ks".to_string(), "Kc".to_string()],
                        seed: Some(8),
                        line: None,
                    },
                ],
            },
            512 * 1024 * 1024,
        )
        .unwrap();

        assert!(response.iterations > 0);
        assert_eq!(response.hands.len(), 2);
        assert!(response.hands.iter().all(|hand| hand.error.is_none()));
        assert!(response.hands.iter().all(|hand| hand
            .events
            .iter()
            .any(|event| matches!(event, TrainingEvent::Terminal { .. }))));
    }

    #[test]
    fn action_ev_matches_upstream_root_value_and_zero_mass_is_unavailable() {
        let solved = solve_request(
            SolveRequest {
                config_toml: RIVER_CONFIG.to_string(),
                hero_player: 0,
                oop_cards: ["As".to_string(), "Ac".to_string()],
                ip_cards: ["Ks".to_string(), "Kc".to_string()],
                seed: Some(7),
            },
            512 * 1024 * 1024,
        ).unwrap();
        let solver = &solved.session.solver;
        let game = solver.game();
        let node = game.tree().root();
        let NodeKind::Decision { actions, .. } = &game.tree().node(node).kind else { panic!("expected decision") };
        let children: Vec<u32> = actions.iter().map(|action| action.child).collect();
        let mass = game.root_weights(1);
        let mut cache = HashMap::new();
        let values = action_ev_by_action(solver, node, 0, mass, 0, &children, &mut cache).unwrap();
        let cached = action_ev_by_action(solver, node, 0, mass, 0, &children, &mut cache).unwrap();
        assert_eq!(values, cached);
        assert_eq!(cache.len(), 1);
        let strategy = solver.average_strategy(node);
        let count = game.combo_count(node, 0);
        let expected = values.iter().enumerate().map(|(i, value)| value * strategy[i * count] as f64).sum::<f64>();
        let upstream = game.root_combo_evs(0, &solver.average())[0] as f64;
        assert!((expected - upstream).abs() < 1e-5, "{expected} vs {upstream}");
        assert!(action_ev_by_action(solver, node, 0, &vec![0.0; mass.len()], 0, &children, &mut cache).is_none());
    }

    #[test]
    fn cached_decision_produces_identical_action_event() {
        let request = || SolveRequest {
            config_toml: RIVER_CONFIG.to_string(), hero_player: 0,
            oop_cards: ["As".to_string(), "Ac".to_string()],
            ip_cards: ["Ks".to_string(), "Kc".to_string()], seed: Some(7),
        };
        let mut a = solve_request(request(), 512 * 1024 * 1024).unwrap().session;
        let mut b = solve_request(request(), 512 * 1024 * 1024).unwrap().session;
        let decision = advance_to_hero_or_terminal(&mut a).unwrap().decision.unwrap();
        advance_to_hero_or_terminal(&mut b).unwrap();
        let selected = decision.expected;
        let cached = apply_hero_action(&mut a, selected, Some(decision)).unwrap();
        let computed = apply_hero_action(&mut b, selected, None).unwrap();
        assert_eq!(serde_json::to_value(cached).unwrap(), serde_json::to_value(computed).unwrap());
    }

    #[test]
    fn river_checkdown_has_analytic_half_pot_value() {
        let config = RIVER_CONFIG.replace("percents = [50.0]", "percents = []");
        let mut solved = solve_request(
            SolveRequest {
                config_toml: config,
                hero_player: 0,
                oop_cards: ["As".to_string(), "Ac".to_string()],
                ip_cards: ["Ks".to_string(), "Kc".to_string()],
                seed: Some(1),
            }, 512 * 1024 * 1024,
        ).unwrap();
        let step = advance_to_hero_or_terminal(&mut solved.session).unwrap();
        let decision = step.decision.unwrap();
        assert_eq!(decision.actions.len(), 1);
        assert_eq!(decision.actions[0].kind, "check");
        let ev = decision.action_evs.unwrap()[0];
        assert!((ev - 1.0).abs() < 1e-5, "Expected +1 BB from a 2 BB pot; got {ev}");
    }

    #[test]
    fn cache_values_remain_private_hand_specific() {
        let config = RIVER_CONFIG.replace("oop_range = \"AsAc\"", "oop_range = \"AsAc,9s9c\"").replace("percents = [50.0]", "percents = []");
        let solved = solve_request(SolveRequest { config_toml: config, hero_player: 0,
            oop_cards: ["As".into(), "Ac".into()], ip_cards: ["Ks".into(), "Kc".into()], seed: Some(1) }, 512 * 1024 * 1024).unwrap();
        let solver = &solved.session.solver;
        let game = solver.game();
        let node = game.root();
        let children = vec![game.child(node, 0)];
        let mut cache = HashMap::new();
        for (a, b, expected) in [("As", "Ac", 1.0), ("9s", "9c", -1.0)] {
            let combo = engine::range::combo_index(parse_card(a).unwrap(), parse_card(b).unwrap()) as u32;
            let slot = game.combo_indices(node, 0).iter().position(|c| *c == combo).unwrap();
            let ev = action_ev_by_action(solver, node, 0, game.root_weights(1), slot, &children, &mut cache).unwrap()[0];
            assert!((ev - expected).abs() < 1e-5);
        }
        assert_eq!(cache.len(), 1);
    }

    #[test]
    fn flop_and_turn_checkdown_evs_match_exhaustive_runouts() {
        for board_text in ["Qs Jh 2h", "Qs Jh 2h 3c"] {
            let mut config = RIVER_CONFIG.replace("Qs Jh 2h 3c 4d", board_text).replace("percents = [50.0]", "percents = []");
            for seat in ["oop", "ip"] { for street in ["flop", "turn"] {
                config.push_str(&format!("\n[sizings.{seat}.{street}]\nbet = {{ percents = [] }}\n"));
            }}
            let mut solved = solve_request(SolveRequest { config_toml: config, hero_player: 0,
                oop_cards: ["As".into(), "Ac".into()], ip_cards: ["Ks".into(), "Kc".into()], seed: Some(1) }, 512 * 1024 * 1024).unwrap();
            let board: Vec<Card> = board_text.split_whitespace().map(|s| parse_card(s).unwrap()).collect();
            let h = [parse_card("As").unwrap(), parse_card("Ac").unwrap()];
            let v = [parse_card("Ks").unwrap(), parse_card("Kc").unwrap()];
            let deck: Vec<Card> = (0..52).filter(|c| !board.contains(c) && !h.contains(c) && !v.contains(c)).collect();
            let mut total = 0.0;
            let mut count = 0;
            for a in 0..deck.len() {
                let remaining: Vec<Option<usize>> = if board.len() == 3 { (a+1..deck.len()).map(Some).collect() } else { vec![None] };
                for b in remaining {
                    let mut runout = board.clone(); runout.push(deck[a]); if let Some(b) = b { runout.push(deck[b]); }
                    let x = engine::evaluator::eval7(&[h[0],h[1],runout[0],runout[1],runout[2],runout[3],runout[4]]);
                    let y = engine::evaluator::eval7(&[v[0],v[1],runout[0],runout[1],runout[2],runout[3],runout[4]]);
                    total += if x > y { 1.0 } else if x < y { -1.0 } else { 0.0 }; count += 1;
                }
            }
            let decision = advance_to_hero_or_terminal(&mut solved.session).unwrap().decision.unwrap();
            let ev = decision.action_evs.unwrap()[0];
            assert!((ev - total / count as f64).abs() < 0.0001, "{board_text}: {ev} != {}", total / count as f64);
        }
    }

    #[test]
    fn batch_solver_rejects_an_empty_sample_list() {
        let result = solve_batch_request(
            BatchSolveRequest {
                config_toml: RIVER_CONFIG.to_string(),
                samples: Vec::new(),
            },
            512 * 1024 * 1024,
        );
        let error = match result {
            Ok(_) => panic!("empty sample list unexpectedly succeeded"),
            Err(error) => error,
        };

        assert_eq!(error.status, StatusCode::BAD_REQUEST);
    }
}
