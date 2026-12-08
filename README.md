# Realm Event UI — Minecraft Bedrock Add-on

A 24/7 event system add-on for Minecraft Bedrock Edition and Realms. Players type `!event` in chat to open a form-based UI showing the current item-collection event and donate items straight from their inventory. Operators can create and configure events through the same UI: choose a target item and amount, open or close the event, and set rewards that are paid either immediately per donation or automatically to every donor when the community goal is met. Event state is stored in dynamic properties, so it persists across restarts and Realm downtime.

## Install

1. Obtain the packaged `RealmEventUI.mcaddon` file.
2. Open (double-tap) the `.mcaddon` on any Bedrock device, or add the **RealmEventUI_BP** behavior pack to your world or Realm via the pack settings.
3. Activate the behavior pack for the world. Cheats are not required.
4. Reload the world or Realm. The add-on depends only on the `@minecraft/server` 2.9.0 script module — no resource pack or textures needed.

## Use

### Players
1. Type `!event` in chat.
2. If an event is open, a UI appears showing the goal (item and amount), current progress, what you are carrying, and the reward.
3. Select **Donate items**, pick how many to donate with the slider, and confirm. The items are removed from your inventory and the progress is announced in chat.
4. New players joining while an event is open receive a one-time message telling them about the event.

### Operators (operators or players with the `event_admin` tag)
1. Type `!event` in chat to open the admin menu.
2. **Create / Rename event** — set the event name.
3. **Set target item & amount** — enter an item ID (e.g. `diamond` or `minecraft:iron_ingot`) and slide to the amount needed (1–6400). This resets progress and donors.
4. **Open / Close event** — opening announces the event to everyone in chat.
5. **Set rewards** — choose a reward item ID, a count per donor (1–64), and whether rewards are given immediately on each donation or only when the goal is met.
6. **Add dummy donation (test)** — record a test donation of 1 to verify completion and payout behavior.
7. **Reset event** — confirm and clear the event, progress, and rewards.

When the collected total reaches the goal, the event closes automatically and rewards are paid to every donor, with overflow dropped at the player's feet if their inventory is full.

## Notes and limits

- One event at a time; each event has a single reward item + count (multiple rewards can be configured by editing the `rewards` list in `scripts/state.js`).
- Event state persists in world dynamic properties, so it survives restarts and works on Realms.
- JSON validity and script entry were verified at build time; in-game form rendering and item payout were not verified in-game.

---

More Minecraft Bedrock add-on projects by EnderDevelopment: https://github.com/EnderDevelopment

Project page: https://dash.enderdevelopment.com/community/41cb1525-6c5c-451a-b4af-80409a75e3df?utm_source=github&utm_medium=readme&utm_campaign=auto_publish&utm_content=41cb1525-6c5c-451a-b4af-80409a75e3df
