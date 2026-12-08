import { world } from "@minecraft/server";

const STATE_KEY = "realm_event_ui:state";

export function defaultState() {
  return {
    // event definition
    name: "",
    itemId: "",
    amount: 0,
    collected: 0,
    open: false,
    // operator-chosen rewards, list of { id, count } given to each donor on completion
    rewards: [],
    // donors: { playerName: amountDonated }
    donors: {},
    completed: false
  };
}

export function loadState() {
  const raw = world.getDynamicProperty(STATE_KEY);
  if (typeof raw === "string") {
    try {
      return { ...defaultState(), ...JSON.parse(raw) };
    } catch {
      // corrupted state, start fresh
    }
  }
  return defaultState();
}

export function saveState(state) {
  world.setDynamicProperty(STATE_KEY, JSON.stringify(state));
}

export function stateSummary(state) {
  const lines = [];
  lines.push(`=== Event: ${state.name || "(unnamed)"} ===`);
  if (state.itemId) {
    lines.push(`Goal: ${state.amount} x ${state.itemId}`);
    lines.push(`Collected: ${state.collected} / ${state.amount}`);
  } else {
    lines.push("No target item set yet.");
  }
  lines.push(`Status: ${state.completed ? "COMPLETED" : state.open ? "OPEN" : "CLOSED"}`);
  if (state.rewards.length > 0) {
    lines.push(
      "Rewards per donor: " +
        state.rewards.map((r) => `${r.count} x ${r.id}`).join(", ")
    );
  } else {
    lines.push("Rewards: none set yet.");
  }
  const donors = Object.entries(state.donors);
  if (donors.length > 0) {
    lines.push(
      "Donors: " + donors.map(([n, a]) => `${n} (${a})`).join(", ")
    );
  }
  return lines.join("\n");
}
