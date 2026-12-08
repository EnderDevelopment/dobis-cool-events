import {
  world,
  system,
  Player,
  ItemStack,
  ActionFormData,
  ModalFormData,
  MessageFormData
} from "@minecraft/server";
import { loadState, saveState, stateSummary, defaultState } from "./state.js";

const PREFIX = "!event";

/** Parse an item argument like "minecraft:diamond" or "diamond" into a full id. */
function normalizeItemId(text) {
  let id = String(text).trim().toLowerCase();
  if (id === "") return "";
  if (!id.includes(":")) id = "minecraft:" + id;
  return id;
}

/** Count how many of an item a player carries. */
function countItem(player, itemId) {
  const inv = player.getComponent("minecraft:inventory");
  if (!inv || !inv.container) return 0;
  let total = 0;
  for (let i = 0; i < inv.container.size; i++) {
    const stack = inv.container.getItem(i);
    if (stack && stack.typeId === itemId) total += stack.amount;
  }
  return total;
}

/** Remove up to count of an item from a player. Returns how many were removed. */
function removeItem(player, itemId, count) {
  const inv = player.getComponent("minecraft:inventory");
  if (!inv || !inv.container) return 0;
  let remaining = count;
  for (let i = 0; i < inv.container.size && remaining > 0; i++) {
    const stack = inv.container.getItem(i);
    if (stack && stack.typeId === itemId) {
      const take = Math.min(stack.amount, remaining);
      remaining -= take;
      if (take >= stack.amount) {
        inv.container.setItem(i, undefined);
      } else {
        stack.amount -= take;
        inv.container.setItem(i, stack);
      }
    }
  }
  return count - remaining;
}

/** Give an item to a player, dropping overflow at their feet if inventory is full. */
function giveItem(player, itemId, count) {
  const inv = player.getComponent("minecraft:inventory");
  const container = inv && inv.container;
  let remaining = count;
  if (container) {
    // fill existing stacks first
    for (let i = 0; i < container.size && remaining > 0; i++) {
      const stack = container.getItem(i);
      if (stack && stack.typeId === itemId && stack.amount < stack.maxAmount) {
        const add = Math.min(stack.maxAmount - stack.amount, remaining);
        stack.amount += add;
        container.setItem(i, stack);
        remaining -= add;
      }
    }
    // then empty slots
    for (let i = 0; i < container.size && remaining > 0; i++) {
      const stack = container.getItem(i);
      if (!stack) {
        const add = Math.min(Math.min(count, 64), remaining);
        container.setItem(i, new ItemStack(itemId, add));
        remaining -= add;
      }
    }
  }
  if (remaining > 0) {
    world.sendMessage(
      `§e[Event] §7Inventory full! ${remaining} x ${itemId} dropped at your feet.`
    );
    const dim = player.dimension;
    for (let i = 0; i < remaining; i += 64) {
      const drop = new ItemStack(itemId, Math.min(64, remaining - i));
      dim.spawnItem(drop, player.location);
    }
  }
}

/** Kick off reward payout to every donor (runs in ticks to spread work). */
function payRewards(state) {
  const donorNames = Object.keys(state.donors);
  world.sendMessage(
    `§a[Event] §fGoal reached! Paying rewards to ${donorNames.length} donor(s)...`
  );
  const players = world.getAllPlayers();
  let index = 0;
  const interval = system.runInterval(() => {
    const donor = players[index];
    if (donor) {
      const amount = state.donors[donor.name] ?? 0;
      if (amount > 0) {
        for (const reward of state.rewards) {
          giveItem(donor, reward.id, reward.count);
        }
        donor.sendMessage(
          `§a[Event] §fThanks for donating ${amount}! Here ${state.rewards.length === 1 ? "is your reward" : "are your rewards"}.`
        );
      }
      index++;
    }
    if (index >= donorNames.length) {
      system.clearRun(interval);
    }
  }, 10);
}

function checkCompletion(state) {
  if (!state.completed && state.amount > 0 && state.collected >= state.amount) {
    state.completed = true;
    state.open = false;
    saveState(state);
    world.sendMessage(
      `§a[Event] §fThe event "${state.name}" is complete! ${state.collected} / ${state.amount} collected.`
    );
    payRewards(state);
    return true;
  }
  return false;
}

/* ----------------------------- Operator menu ----------------------------- */

function isOperator(player) {
  return player.isOp === true || player.hasTag("event_admin");
}

function openOperatorMenu(player) {
  const state = loadState();
  const form = new ActionFormData()
    .title("Event Admin")
    .body(stateSummary(state))
    .button("Create / Rename event")
    .button("Set target item & amount")
    .button(state.open ? "Close event" : "Open event")
    .button("Set rewards")
    .button("Add dummy donation (test)")
    .button("Reset event");
  form.show(player).then((res) => {
    if (res.canceled) return;
    switch (res.selection) {
      case 0: return askName(player);
      case 1: return askItem(player);
      case 2: return toggleOpen(player, state);
      case 3: return askRewards(player);
      case 4: return addTestDonation(player, state);
      case 5: return confirmReset(player);
    }
  }).catch(() => {});
}

function askName(player) {
  const state = loadState();
  new ModalFormData()
    .title("Event Name")
    .textField("Event name:", "Community Diamond Drive")
    .show(player)
    .then((res) => {
      if (res.canceled) return;
      state.name = String(res.formValues[0]).trim() || state.name || "Unnamed Event";
      saveState(state);
      player.sendMessage(`§a[Event] §fName set to "${state.name}".`);
      openOperatorMenu(player);
    })
    .catch(() => {});
}

function askItem(player) {
  new ModalFormData()
    .title("Target Item")
    .textField("Item ID (e.g. diamond or minecraft:iron_ingot):", "diamond")
    .slider("Amount needed:", 1, 6400, { valueStep: 1, defaultValue: 64 })
    .show(player)
    .then((res) => {
      if (res.canceled) return;
      const state = loadState();
      const itemId = normalizeItemId(res.formValues[0]);
      if (!itemId) {
        player.sendMessage("§c[Event] Item ID cannot be empty.");
        return;
      }
      const amount = Math.max(1, Math.floor(Number(res.formValues[1]) || 1));
      state.itemId = itemId;
      state.amount = amount;
      state.collected = 0;
      state.donors = {};
      state.completed = false;
      saveState(state);
      player.sendMessage(`§a[Event] §fGoal set: ${amount} x ${itemId}. Progress reset.`);
      openOperatorMenu(player);
    })
    .catch(() => {});
}

function toggleOpen(player, state) {
  const s = loadState();
  if (!s.itemId) {
    player.sendMessage("§c[Event] Set a target item first.");
    openOperatorMenu(player);
    return;
  }
  s.open = !s.open;
  saveState(s);
  world.sendMessage(
    s.open
      ? `§a[Event] §f"${s.name}" is now OPEN! Goal: ${s.amount} x ${s.itemId}. Use !event to donate.`
      : `§e[Event] §f"${s.name}" is now closed.`
  );
  openOperatorMenu(player);
}

function askRewards(player) {
  new ModalFormData()
    .title("Rewards (per donor)")
    .textField("Reward item ID (empty = none):", "minecraft:emerald")
    .slider("Reward count per donor:", 1, 64, { valueStep: 1, defaultValue: 1 })
    .toggle("Give rewards to ALL donors (off = only if goal met)", true)
    .show(player)
    .then((res) => {
      if (res.canceled) return;
      const state = loadState();
      const id = normalizeItemId(res.formValues[0]);
      const count = Math.max(1, Math.floor(Number(res.formValues[1]) || 1));
      const immediate = res.formValues[2] === true;
      state.rewards = id ? [{ id, count }] : [];
      state.rewardAllDonors = immediate;
      saveState(state);
      player.sendMessage(
        state.rewards.length
          ? `§a[Event] §fRewards set: ${count} x ${id} per donor (${immediate ? "given immediately on each donation" : "given when the event completes"}).`
          : "§e[Event] Rewards cleared."
      );
      openOperatorMenu(player);
    })
    .catch(() => {});
}

function addTestDonation(player, state) {
  const s = loadState();
  s.collected = Math.min(s.amount, s.collected + 1);
  s.donors[player.name] = (s.donors[player.name] ?? 0) + 1;
  saveState(s);
  player.sendMessage("§7[Event] Test donation of 1 recorded.");
  checkCompletion(s);
  openOperatorMenu(player);
}

function confirmReset(player) {
  new MessageFormData()
    .title("Reset Event?")
    .body("This deletes the event, its progress and its rewards.")
    .button2("Reset")
    .button1("Cancel")
    .show(player)
    .then((res) => {
      if (res.canceled || res.selection !== 0) return;
      saveState(defaultState());
      player.sendMessage("§e[Event] Event reset.");
      openOperatorMenu(player);
    })
    .catch(() => {});
}

/* ----------------------------- Player menu ----------------------------- */

function openPlayerMenu(player) {
  const state = loadState();
  if (!state.open || !state.itemId) {
    player.sendMessage("§e[Event] §fNo event is currently open.");
    return;
  }
  const carried = countItem(player, state.itemId);
  const form = new ActionFormData()
    .title(state.name || "Community Event")
    .body(
      `Goal: ${state.amount} x ${state.itemId}\n` +
      `Progress: ${state.collected} / ${state.amount}\n` +
      `You are carrying: ${carried}\n\n` +
      `Reward: ${state.rewards.length ? state.rewards.map((r) => `${r.count} x ${r.id}`).join(", ") : "none set"}`
    )
    .button("Donate items")
    .button("View event info");
  form.show(player).then((res) => {
    if (res.canceled) return;
    if (res.selection === 0) return askDonate(player, carried);
    if (res.selection === 1) player.sendMessage(stateSummary(loadState()));
  }).catch(() => {});
}

function askDonate(player, carried) {
  const state = loadState();
  if (carried <= 0) {
    player.sendMessage(`§e[Event] §fYou are not carrying any ${state.itemId}.`);
    return;
  }
  new ModalFormData()
    .title("Donate")
    .slider(`How many ${state.itemId.replace("minecraft:", "")} to donate?`, 1, carried, { valueStep: 1, defaultValue: carried })
    .show(player)
    .then((res) => {
      if (res.canceled) return;
      donate(player, Math.max(1, Math.floor(Number(res.formValues[0]) || 1)));
    })
    .catch(() => {});
}

function donate(player, wanted) {
  const state = loadState();
  if (!state.open || state.completed) {
    player.sendMessage("§e[Event] §fThe event is not accepting donations.");
    return;
  }
  const taken = removeItem(player, state.itemId, wanted);
  if (taken <= 0) {
    player.sendMessage(`§e[Event] §fYou have no ${state.itemId} to donate.`);
    return;
  }
  state.collected += taken;
  state.donors[player.name] = (state.donors[player.name] ?? 0) + taken;
  saveState(state);
  world.sendMessage(
    `§a[Event] §f${player.name} donated ${taken} x ${state.itemId}. Progress: ${state.collected} / ${state.amount}`
  );
  if (state.rewardAllDonors) {
    for (const reward of state.rewards) {
      giveItem(player, reward.id, reward.count);
    }
  }
  checkCompletion(state);
}

/* ----------------------------- Chat commands ----------------------------- */

world.beforeEvents.chatSend.subscribe((ev) => {
  const message = ev.message.trim();
  if (!message.startsWith(PREFIX)) return;
  ev.cancel = true;
  const player = ev.sender;
  system.run(() => {
    if (isOperator(player)) {
      openOperatorMenu(player);
    } else {
      openPlayerMenu(player);
    }
  });
});

world.afterEvents.playerSpawn.subscribe((ev) => {
  if (ev.initialSpawn) {
    system.runTimeout(() => {
      const state = loadState();
      if (state.open && state.itemId) {
        ev.player.sendMessage(
          `§a[Event] §f"${state.name}" is open: donate ${state.amount} x ${state.itemId} ` +
            `(${state.collected}/${state.amount} so far). Type ${PREFIX} in chat to join in.`
        );
      }
    }, 100);
  }
});
