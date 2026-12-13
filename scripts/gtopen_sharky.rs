//! Offline example for GTOpen 3785ce5a. Copy into crates/solver/examples.
//! Only a bounded HU river tree. No GPU, ICM, rake or trained networks.
use serde_json::json;
use solver::{PathStep, RunOptions, Solver, Spot, Storage};
use std::sync::{atomic::AtomicBool, Arc};

fn main() {
    let street = json!({"bet":[{"PotPct":50.0}], "raise":[], "donk":[]});
    let sizing = vec![street; 3];
    let mut config = json!({
        "board":"Qs Jh 2h 3c 4d", "range_oop":"AA", "range_ip":"KK",
        "tree":{"starting_pot":2.0, "effective_stack":10.0,
          "rake_pct":0.0, "rake_cap":0.0, "oop":sizing, "ip":sizing,
          "allin_threshold":0.85, "add_allin":false, "max_raises":0}
    });
    let drill = std::env::args().nth(1).as_deref() == Some("drill");
    if drill {
        config["range_oop"] = json!("AA,KK,QQ,JJ,AKs,ATs,98s");
        config["range_ip"] = json!("AA,KK,QQ,TT,AQs,KQs,98s");
        config["tree"]["effective_stack"] = json!(1.0);
    }
    let spot = Spot::new(serde_json::from_value(config.clone()).unwrap()).unwrap();
    let mut solver = Solver::with_storage(Arc::new(spot), Storage::F32);
    let stop = AtomicBool::new(false);
    let progress = solver.run(&RunOptions {
        max_iterations: 100, target_exploit_pct: 0.0, check_every: 10,
    }, &stop, |_| {});
    solver.ensure_symmetric();
    let root = solver.node_view(&[]).unwrap();
    let bet = root.actions.iter().position(|a| a.kind == "bet").unwrap();
    let facing = solver.node_view(&[PathStep::Action { index: bet }]).unwrap();
    let mut nodes = vec![root, facing];
    if drill {
        let check = nodes[0].actions.iter().position(|a| a.kind == "check").unwrap();
        let ip = solver.node_view(&[PathStep::Action { index: check }]).unwrap();
        let shove = ip.actions.iter().position(|a| a.kind == "bet").unwrap();
        nodes.push(ip);
        nodes.push(solver.node_view(&[PathStep::Action { index: check },
            PathStep::Action { index: shove }]).unwrap());
    }
    println!("{}", json!({"config":config,"iterations":progress.iteration,
        "exploitPctPot":progress.exploit_pct_pot,"nodes":nodes}));
}
