use engine::cards::{parse_card, Card};
use engine::evaluator::eval7;
use serde_json::Value;

fn cards(label: &str) -> Vec<[Card; 2]> {
    let ranks: Vec<char> = label.chars().collect();
    let mut result = Vec::new();
    for a in "cdhs".chars() { for b in "cdhs".chars() {
        let x = parse_card(&format!("{}{a}", ranks[0])).unwrap();
        let y = parse_card(&format!("{}{b}", ranks[1])).unwrap();
        if x == y || (ranks[0] == ranks[1] && x > y) { continue; }
        if ranks.len() == 3 && ((ranks[2] == 's') != (a == b)) { continue; }
        result.push([x, y]);
    }}
    result
}

fn main() {
    let table: Value = serde_json::from_str(include_str!("../../../data/equity/georgelipoker-preflop-equity.json")).unwrap();
    let classes = table["data"]["classes"].as_array().unwrap();
    for (hero, villain) in [("AA", "KK"), ("AKs", "QQ"), ("AKs", "AKo"), ("22", "AA")] {
        let started = std::time::Instant::now();
        let h = cards(hero)[0];
        let mut counts = [0u64; 3];
        let mut assignments = 0;
        for v in cards(villain) {
            if v.iter().any(|c| h.contains(c)) { continue; }
            assignments += 1;
            let deck: Vec<Card> = (0..52).filter(|c| !h.contains(c) && !v.contains(c)).collect();
            for a in 0..44 { for b in a+1..45 { for c in b+1..46 { for d in c+1..47 { for e in d+1..48 {
                let x = eval7(&[h[0], h[1], deck[a], deck[b], deck[c], deck[d], deck[e]]);
                let y = eval7(&[v[0], v[1], deck[a], deck[b], deck[c], deck[d], deck[e]]);
                counts[if x > y { 0 } else if x == y { 1 } else { 2 }] += 1;
            }}}}}
        }
        let total: u64 = counts.iter().sum();
        assert_eq!(total, assignments * 1_712_304);
        let i = classes.iter().position(|s| s.as_str() == Some(&hero.to_lowercase())).unwrap();
        let j = classes.iter().position(|s| s.as_str() == Some(&villain.to_lowercase())).unwrap();
        let mut largest_error = 0.0f64;
        for k in 0..3 {
            let error = (counts[k] as f64 / total as f64 - table["data"]["matrix"][i][j][k].as_f64().unwrap()).abs();
            largest_error = largest_error.max(error);
            assert!(error <= 0.0000101, "Table mismatch {hero} vs {villain}: component {k}, error {error}");
        }
        println!("{hero} vs {villain}: {total} boards, max table error {largest_error:.8}, {:.2}s", started.elapsed().as_secs_f64());
    }
}
