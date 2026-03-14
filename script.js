// YEAR IN FOOTER
document.addEventListener("DOMContentLoaded", function () {
  var yearSpan = document.getElementById("year");
  if (yearSpan) {
    yearSpan.textContent = new Date().getFullYear();
  }
});

// GLOBALS
var game;
var board;
var engine;
var engineDepth = 12;
var isEngineThinking = false;

// INIT
document.addEventListener("DOMContentLoaded", function () {
  game = new Chess();

  board = Chessboard("board", {
    draggable: true,
    position: "start",
    moveSpeed: "fast",
    snapbackSpeed: 150,
    snapSpeed: 100,
    onDrop: onDrop,
    onSnapEnd: onSnapEnd
  });

  initEngine();
  updateStatus("Game in progress");
  logMessage("Engine initialized. You play White.");
});

// INIT STOCKFISH
function initEngine() {
  try {
    engine = STOCKFISH();
    engine.onmessage = function (event) {
      handleEngineMessage(event);
    };
    sendToEngine("uci");
    sendToEngine("isready");
  } catch (e) {
    logMessage("Engine failed to initialize.");
  }
}

// SEND COMMAND TO ENGINE
function sendToEngine(cmd) {
  if (!engine) return;
  engine.postMessage(cmd);
}

// ENGINE MESSAGE HANDLER
function handleEngineMessage(event) {
  var line = ("" + event.data).trim();
  if (!line) return;

  logDebug(line);

  if (line.startsWith("info")) {
    parseEngineInfo(line);
  } else if (line.startsWith("bestmove")) {
    var parts = line.split(" ");
    var best = parts[1];
    if (best && best !== "(none)") {
      applyEngineMove(best);
    } else {
      logMessage("Engine has no move (possibly game over).");
    }
    isEngineThinking = false;
  }
}

// PARSE ENGINE INFO (DEPTH, SCORE)
function parseEngineInfo(line) {
  var depthMatch = line.match(/depth\s+(\d+)/);
  var scoreMatch = line.match(/score\s+(cp|mate)\s+(-?\d+)/);

  var depthEl = document.getElementById("engine-depth");
  var evalEl = document.getElementById("engine-eval");

  if (depthMatch && depthEl) {
    depthEl.textContent = depthMatch[1];
  }

  if (scoreMatch && evalEl) {
    var type = scoreMatch[1];
    var value = parseInt(scoreMatch[2], 10);
    if (type === "cp") {
      var pawns = (value / 100).toFixed(2);
      evalEl.textContent = pawns + " (cp)";
    } else if (type === "mate") {
      evalEl.textContent = "Mate in " + value;
    }
  }
}

// APPLY ENGINE MOVE
function applyEngineMove(bestmove) {
  var from = bestmove.substring(0, 2);
  var to = bestmove.substring(2, 4);
  var promotion = bestmove.length > 4 ? bestmove[4] : null;

  var moveObj = {
    from: from,
    to: to
  };

  if (promotion) {
    moveObj.promotion = promotion;
  }

  var move = game.move(moveObj);
  if (move === null) {
    logMessage("Engine suggested illegal move: " + bestmove);
    return;
  }

  board.position(game.fen());
  addMoveToHistory();
  updateStatus("Engine moved: " + move.san);
  updateTurnIndicator();
  updateBestMoveDisplay(bestmove);
}

// ON DROP (HUMAN MOVE)
function onDrop(source, target) {
  if (isEngineThinking) {
    return "snapback";
  }

  var move = game.move({
    from: source,
    to: target,
    promotion: "q"
  });

  if (move === null) {
    return "snapback";
  }

  addMoveToHistory();
  updateStatus("You played: " + move.san);
  updateTurnIndicator();

  if (!game.game_over()) {
    window.setTimeout(function () {
      makeEngineMove();
    }, 200);
  } else {
    updateStatus("Game over.");
  }
}

// AFTER SNAP
function onSnapEnd() {
  board.position(game.fen());
}

// ENGINE MOVE
function makeEngineMove() {
  if (!engine) {
    logMessage("Engine not available.");
    return;
  }

  if (game.game_over()) {
    updateStatus("Game over.");
    return;
  }

  isEngineThinking = true;
  var fen = game.fen();
  sendToEngine("position fen " + fen);
  sendToEngine("go depth " + engineDepth);
  updateStatus("Engine is thinking...");
}

// NEW GAME
function newGame() {
  game.reset();
  board.position("start");
  clearMoveHistory();
  clearLog();
  updateStatus("New game started. You play White.");
  updateTurnIndicator();
}

// UNDO LAST MOVE (HUMAN + ENGINE)
function undoLastMove() {
  if (isEngineThinking) return;

  game.undo(); // engine move
  game.undo(); // human move
  board.position(game.fen());
  addMoveToHistory();
  updateStatus("Last pair of moves undone.");
  updateTurnIndicator();
}

// STATUS
function updateStatus(text) {
  var statusEl = document.getElementById("status-indicator");
  if (!statusEl) return;

  if (game.in_checkmate()) {
    statusEl.textContent = "Checkmate. Game over.";
  } else if (game.in_draw()) {
    statusEl.textContent = "Draw. Game over.";
  } else if (game.in_check()) {
    statusEl.textContent = (game.turn() === "w" ? "White" : "Black") + " is in check.";
  } else {
    statusEl.textContent = text || "Game in progress.";
  }
}

// TURN INDICATOR
function updateTurnIndicator() {
  var turnEl = document.getElementById("turn-indicator");
  if (!turnEl) return;
  turnEl.textContent = game.turn() === "w" ? "White" : "Black";
}

// MOVE HISTORY
function addMoveToHistory() {
  var historyEl = document.getElementById("move-history");
  if (!historyEl) return;

  var moves = game.history({ verbose: true });
  historyEl.innerHTML = "";

  for (var i = 0; i < moves.length; i += 2) {
    var li = document.createElement("li");
    var moveNumber = i / 2 + 1;

    var whiteMove = moves[i] ? moves[i].san : "";
    var blackMove = moves[i + 1] ? moves[i + 1].san : "";

    var spanNumber = document.createElement("span");
    spanNumber.textContent = moveNumber + ".";
    spanNumber.style.minWidth = "24px";

    var spanWhite = document.createElement("span");
    spanWhite.textContent = whiteMove;

    var spanBlack = document.createElement("span");
    spanBlack.textContent = blackMove;

    li.appendChild(spanNumber);
    li.appendChild(spanWhite);
    li.appendChild(spanBlack);

    historyEl.appendChild(li);
  }
}

function clearMoveHistory() {
  var historyEl = document.getElementById("move-history");
  if (historyEl) historyEl.innerHTML = "";
}

// LOGGING
function logMessage(text) {
  var logEl = document.getElementById("log");
  if (!logEl) return;

  var entry = document.createElement("div");
  entry.className = "log-entry";
  entry.textContent = text;

  logEl.appendChild(entry);
  logEl.scrollTop = logEl.scrollHeight;
}

function clearLog() {
  var logEl = document.getElementById("log");
  if (logEl) logEl.innerHTML = "";
}

// DEBUG LOG (OPTIONAL – ENGINE SPAM)
function logDebug(text) {
  // ak chceš vidieť všetky engine info, môžeš odkomentovať:
  // logMessage("[ENGINE] " + text);
}

// BEST MOVE DISPLAY
function updateBestMoveDisplay(bestmove) {
  var bestEl = document.getElementById("engine-bestmove");
  if (!bestEl) return;
  bestEl.textContent = bestmove;
}
