import { test, describe } from "node:test";
import assert from "node:assert/strict";

function createState() {
  return {
    isSessionActive: false,
    sessionAnswered: false,
    scores: {},
    clients: new Map(),
  };
}
function join(state, username, role) {
  if (state.isSessionActive) {
    return {
      ok: false,
      error: "Sesi sudah berjalan. Tunggu sesi berikutnya.",
    };
  }

  if (role === "player" && state.scores[username] === undefined) {
    state.scores[username] = 0;
  }

  return { ok: true };
}

function start(state, role) {
  if (role !== "host") {
    return {
      ok: false,
      error: "Hanya host yang bisa memulai sesi.",
    };
  }

  state.isSessionActive = true;
  state.sessionAnswered = false;

  Object.keys(state.scores).forEach((k) => {
    state.scores[k] = 0;
  });

  return { ok: true };
}

function buzz(state, username, role, answer, correctAnswer) {
  if (role !== "player") {
    return {
      ok: false,
      error: "Bukan player.",
    };
  }

  if (!state.isSessionActive) {
    return {
      ok: false,
      error: "Sesi tidak aktif.",
    };
  }

  if (state.sessionAnswered) {
    return {
      ok: false,
      error: "Sudah ada yang menjawab.",
    };
  }

  state.sessionAnswered = true;

  const correct = answer === correctAnswer;

  if (correct) {
    state.scores[username] += 100;
  }

  return {
    ok: true,
    correct,
    scores: { ...state.scores },
  };
}

function nextQuestion(state, role) {
  if (role !== "host") {
    return {
      ok: false,
      error: "Hanya host yang bisa pindah soal.",
    };
  }

  state.sessionAnswered = false;

  return { ok: true };
}

function reset(state, role) {
  if (role !== "host") {
    return {
      ok: false,
      error: "Hanya host yang bisa reset.",
    };
  }

  state.isSessionActive = false;
  state.sessionAnswered = false;

  Object.keys(state.scores).forEach((k) => {
    state.scores[k] = 0;
  });

  return { ok: true };
}

// ── TESTING ─────────────────────────────────────────────

describe("JOIN TEST", () => {
  test("Player berhasil join", () => {
    const state = createState();

    const result = join(state, "NarutoFan", "player");

    assert.equal(result.ok, true);
    assert.equal(state.scores["NarutoFan"], 0);
  });

  test("Host tidak masuk leaderboard", () => {
    const state = createState();

    join(state, "Admin", "host");

    assert.equal(state.scores["Admin"], undefined);
  });

  test("Join gagal saat session aktif", () => {
    const state = createState();

    start(state, "host");

    const result = join(state, "Player2", "player");

    assert.equal(result.ok, false);
  });
});

describe("SESSION TEST", () => {
  test("Host dapat memulai session", () => {
    const state = createState();

    const result = start(state, "host");

    assert.equal(result.ok, true);
    assert.equal(state.isSessionActive, true);
  });

  test("Player tidak dapat memulai session", () => {
    const state = createState();

    const result = start(state, "player");

    assert.equal(result.ok, false);
  });
});

describe("BUZZ TEST", () => {
  test("Jawaban benar mendapat 100 poin", () => {
    const state = createState();

    join(state, "Luffy", "player");
    start(state, "host");

    const result = buzz(state, "Luffy", "player", "One Piece", "One Piece");

    assert.equal(result.correct, true);
    assert.equal(state.scores["Luffy"], 100);
  });

  test("Jawaban salah tidak menambah poin", () => {
    const state = createState();

    join(state, "Sasuke", "player");
    start(state, "host");

    buzz(state, "Sasuke", "player", "Bleach", "Naruto");

    assert.equal(state.scores["Sasuke"], 0);
  });

  test("Hanya satu player dapat menjawab", () => {
    const state = createState();

    join(state, "A", "player");
    join(state, "B", "player");

    start(state, "host");

    buzz(state, "A", "player", "Naruto", "Naruto");

    const result = buzz(state, "B", "player", "Naruto", "Naruto");

    assert.equal(result.ok, false);
  });
});

describe("NEXT QUESTION TEST", () => {
  test("Host dapat pindah soal", () => {
    const state = createState();

    join(state, "Player", "player");
    start(state, "host");

    buzz(state, "Player", "player", "Naruto", "Naruto");

    assert.equal(state.sessionAnswered, true);

    nextQuestion(state, "host");

    assert.equal(state.sessionAnswered, false);
  });
});

describe("RESET TEST", () => {
  test("Reset mengembalikan score menjadi 0", () => {
    const state = createState();

    join(state, "Ichigo", "player");

    start(state, "host");

    buzz(state, "Ichigo", "player", "Bleach", "Bleach");

    assert.equal(state.scores["Ichigo"], 100);

    reset(state, "host");

    assert.equal(state.scores["Ichigo"], 0);
    assert.equal(state.isSessionActive, false);
  });

  test("Player tidak dapat reset game", () => {
    const state = createState();

    const result = reset(state, "player");

    assert.equal(result.ok, false);
  });
});
