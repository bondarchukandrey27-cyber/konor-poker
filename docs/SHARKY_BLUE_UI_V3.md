# Club V3 design implementation
Based on Blue V2 (6bb8c548ad17de1e85c417a8cb58ce7fc8ccd5b1); isolated from EV work. Two main tabs, Play and Review. Remaining existing routes retain navigation and styling.
- Richer emerald/teal felt with brass rail and fine texture, larger readable cards, dynamic pot and sidepot information, chip animation destinations moved away from cards.
- 30 deliberately specified vector opponent identities plus Hero and KONOR; shared expressions, no external art dependency, no strategy or hidden-card inputs. Coach uses the same character system; detailed EV and personal advice are expandable.
- History filters saved hands by recorded correctness, shows recorded hero EV loss when present. Review shows saved per-street counts and opens the error history; no fabricated statistics.
- Profile art, progress, settings, preflop drill, KONOR questions, focus and reduced-motion treatment. Existing action callbacks and game/API code retained.
- This is a design branch; full app build, mobile layout (particularly 8/9-max), real Telegram authentication, action flow and visual approval remain necessary. No production changes. Existing math and drill limitations are not fixed here.
