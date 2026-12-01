//! Evaluate the exact quantized strategy already shipped with the trainer.
//! This does not run CFR or substitute strategies from a different solve.
use std::{fs::File, io::{BufRead, BufReader, BufWriter, Write}};
use engine::{br::{self, StrategyProfile, subtree_values}, config::SolveConfig, game::{Game, NodeInfo}, nlhe::NlheGame, tree::{NodeKind, ActionLabel}};
use serde::Deserialize;
use serde_json::{Value, json};

#[derive(Deserialize)]
struct InputNode { node: u32, line: String, player: u8, actions: Vec<Value>, combos: Vec<u32>, strategy: Vec<u16> }
struct Profile { strategies: Vec<Vec<f32>> }
impl StrategyProfile for Profile {
    fn strategy_into(&self, node: u32, out: &mut [f32]) { out.copy_from_slice(&self.strategies[node as usize]); }
}
fn action_json(action: ActionLabel) -> Value {
    match action {
        ActionLabel::Fold => json!({"kind":"Fold"}), ActionLabel::Check => json!({"kind":"Check"}),
        ActionLabel::Call => json!({"kind":"Call"}), ActionLabel::AllIn => json!({"kind":"AllIn"}),
        ActionLabel::Bet(amount) => json!({"kind":"Bet","amount":amount}),
        ActionLabel::Raise(amount) => json!({"kind":"Raise","amount":amount}),
    }
}
fn normalize(reach: &mut [f32]) {
    let maximum = reach.iter().copied().fold(0.0f32, f32::max);
    if maximum > 0.0 { for value in reach { *value /= maximum; } }
}
fn walk(game: &NlheGame, profile: &Profile, node: u32, reach: [Vec<f32>; 2], writer: &mut BufWriter<File>, stats: &mut [usize; 3], bound: f64) {
    match game.node(node) {
        NodeInfo::Terminal => {},
        NodeInfo::Chance { num_outcomes } => {
            for outcome in 0..num_outcomes {
                let edge = game.chance_outcome(node, outcome);
                let mut next: [Vec<f32>; 2] = std::array::from_fn(|p| edge.parent_of_child[p].iter().map(|&slot| reach[p][slot as usize]).collect());
                // Every chance weight here is constant across the live combinations.
                // It cancels from conditional EV; rescaling prevents rare-path underflow.
                for side in &mut next { normalize(side); }
                walk(game, profile, edge.child, next, writer, stats, bound);
            }
        },
        NodeInfo::Decision { player, num_actions } => {
            let count = game.combo_count(node, player);
            let opponent = &reach[1 - player as usize];
            let mass = game.compatible_mass(node, player, opponent);
            let mut evs = Vec::with_capacity(count * num_actions);
            for action in 0..num_actions {
                let child = game.child(node, action);
                let mut values = vec![0.0; count];
                subtree_values(game, child, player, profile, opponent, false, &mut values);
                for (value, mass) in values.iter().zip(&mass) {
                    let ev = (*value / *mass) as f64;
                    let encoded = if *mass > f32::EPSILON && ev.is_finite() && ev.abs() <= bound + 0.001 { Some((ev * 10000.0).round() as i32) } else { None };
                    stats[1 + usize::from(encoded.is_none())] += 1;
                    evs.push(encoded);
                }
            }
            serde_json::to_writer(&mut *writer, &json!({"node":node,"action_evs_q":evs})).unwrap();
            writer.write_all(b"\n").unwrap();
            stats[0] += 1;
            if stats[0] % 10000 == 0 { eprintln!("Exported {} strategy nodes", stats[0]); }
            for action in 0..num_actions {
                let mut next = reach.clone();
                for (slot, value) in next[player as usize].iter_mut().enumerate() { *value *= profile.strategies[node as usize][action * count + slot]; }
                normalize(&mut next[player as usize]);
                walk(game, profile, game.child(node, action), next, writer, stats, bound);
            }
        },
    }
}
fn main() {
    let args: Vec<String> = std::env::args().collect();
    assert_eq!(args.len(), 4, "Usage: export_profile_evs index.json profile.jsonl evs.jsonl");
    let index: Value = serde_json::from_reader(File::open(&args[1]).unwrap()).unwrap();
    let config: SolveConfig = serde_json::from_value(index["header"]["config"].clone()).unwrap();
    assert!(config.tournament.is_none());
    let game = NlheGame::new(&config).unwrap();
    assert_eq!(game.num_nodes() as u64, index["header"]["node_count"].as_u64().unwrap());
    let mut profile = Profile { strategies: vec![Vec::new(); game.num_nodes()] };
    let mut loaded = 0;
    for line in BufReader::new(File::open(&args[2]).unwrap()).lines() {
        let row: InputNode = serde_json::from_str(&line.unwrap()).unwrap();
        assert!(profile.strategies[row.node as usize].is_empty(), "duplicate strategy node");
        assert_eq!(game.tree().resolve_line(&row.line).unwrap(), row.node);
        let NodeKind::Decision { player, actions } = &game.tree().node(row.node).kind else { panic!("Not a decision"); };
        assert_eq!(*player, row.player);
        assert_eq!(row.combos.as_slice(), game.combo_indices(row.node, *player));
        assert_eq!(actions.iter().map(|a| action_json(a.label)).collect::<Vec<_>>(), row.actions);
        let count = row.combos.len();
        assert_eq!(row.strategy.len(), count * actions.len());
        let mut strategy = vec![0.0; row.strategy.len()];
        for combo in 0..count {
            let sum: u32 = (0..actions.len()).map(|a| row.strategy[a * count + combo] as u32).sum();
            assert!(sum > 0 && (sum as i32 - 65535).abs() <= actions.len() as i32);
            for a in 0..actions.len() { strategy[a * count + combo] = row.strategy[a * count + combo] as f32 / sum as f32; }
        }
        profile.strategies[row.node as usize] = strategy;
        loaded += 1;
    }
    assert_eq!(loaded, index["count"].as_u64().unwrap());
    let root_evs = [br::expected_value(&game, 0, &profile), br::expected_value(&game, 1, &profile)];
    for p in 0..2 { assert!((root_evs[p] as f64 - index["header"]["meta"]["root_evs"]["zero_sum"][p].as_f64().unwrap()).abs() < 0.002, "Root EV does not match original export"); }
    let convergence = br::exploitability(&game, &profile).pct_of_pot;
    let mut writer = BufWriter::new(File::create(&args[3]).unwrap());
    let mut stats = [0usize; 3];
    let reach = [game.root_weights(0).to_vec(), game.root_weights(1).to_vec()];
    walk(&game, &profile, game.root(), reach, &mut writer, &mut stats, config.starting_pot / 2.0 + config.effective_stack);
    writer.flush().unwrap();
    assert_eq!(stats[0] as u64, loaded);
    let report = json!({"nodes":stats[0],"coveredActionValues":stats[1],"unavailableActionValues":stats[2],"rootEvs":root_evs,"exploitabilityPctOfPot":convergence,"unit":"bb","scale":10000,"source":"quantized-export-profile","engineRevision":"5fc7ee3d92b823b6c58e4f58cbee7d50d5e9e6de"});
    std::fs::write(format!("{}.report.json", &args[3]), serde_json::to_string_pretty(&report).unwrap()).unwrap();
    println!("{report}");
}
