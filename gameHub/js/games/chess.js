let chessActive = false;

const chessGlyphs = {
    white: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
    black: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
};

function initChess() {
    const gameElement = document.getElementById("chessGame");

    if (!gameElement) {
        throw new Error("Chess game container not found.");
    }

    gameElement.innerHTML = `
        <section class="chess-game" aria-label="Schachpartie">
            <div class="chess-header">
                <div>
                    <h2>Schach</h2>
                    <p id="chessStatus" aria-live="polite"></p>
                </div>
                <button id="chessRestart" type="button">Neues Spiel</button>
            </div>
            <label class="chess-options" for="chessPromotion">
                Bauernumwandlung
                <select id="chessPromotion">
                    <option value="q">Dame</option>
                    <option value="r">Turm</option>
                    <option value="b">Läufer</option>
                    <option value="n">Springer</option>
                </select>
            </label>
            <div id="chessBoard" class="chess-board" role="grid" aria-label="Schachbrett"></div>
            <div class="chess-coordinates" aria-hidden="true">
                <span>a</span><span>b</span><span>c</span><span>d</span>
                <span>e</span><span>f</span><span>g</span><span>h</span>
            </div>
            <section class="chess-captures" aria-label="Schlagbilanz">
                <h3>Schlagbilanz</h3>
                <div class="chess-capture-columns">
                    <div class="chess-capture-panel">
                        <h4>Von Weiss geschlagen</h4>
                        <div id="whiteCaptures" class="chess-capture-pieces" aria-live="polite"></div>
                    </div>
                    <div class="chess-capture-panel">
                        <h4>Von Schwarz geschlagen</h4>
                        <div id="blackCaptures" class="chess-capture-pieces" aria-live="polite"></div>
                    </div>
                </div>
            </section>
        </section>
    `;

    const boardElement = gameElement.querySelector("#chessBoard");
    const statusElement = gameElement.querySelector("#chessStatus");
    const promotionElement = gameElement.querySelector("#chessPromotion");
    const restartButton = gameElement.querySelector("#chessRestart");
    const whiteCapturesElement = gameElement.querySelector("#whiteCaptures");
    const blackCapturesElement = gameElement.querySelector("#blackCaptures");
    const home = ["r", "n", "b", "q", "k", "b", "n", "r"];

    let state;
    let selected = null;
    let lastMove = null;
    chessActive = true;

    function newGame() {
        chessActive = true;
        const board = Array.from({ length: 8 }, () => Array(8).fill(null));

        for (let col = 0; col < 8; col++) {
            board[0][col] = { type: home[col], color: "black", moved: false };
            board[1][col] = { type: "p", color: "black", moved: false };
            board[6][col] = { type: "p", color: "white", moved: false };
            board[7][col] = { type: home[col], color: "white", moved: false };
        }

        state = {
            board,
            turn: "white",
            enPassant: null,
            halfmoveClock: 0,
            positionCounts: {},
            capturedPieces: { white: [], black: [] }
        };
        state.positionCounts[positionKey(state)] = 1;
        selected = null;
        lastMove = null;
        render();
        updateStatus();
    }

    function cloneState(source) {
        return {
            board: source.board.map(row => row.map(piece => piece && { ...piece })),
            turn: source.turn,
            enPassant: source.enPassant && { ...source.enPassant },
            halfmoveClock: source.halfmoveClock,
            positionCounts: { ...source.positionCounts },
            capturedPieces: {
                white: source.capturedPieces.white.map(piece => ({ ...piece })),
                black: source.capturedPieces.black.map(piece => ({ ...piece }))
            }
        };
    }

    function findKing(position, color) {
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const piece = position.board[row][col];
                if (piece && piece.color === color && piece.type === "k") {
                    return { row, col };
                }
            }
        }

        return null;
    }

    function isSquareAttacked(position, row, col, byColor) {
        const pawnRow = row + (byColor === "white" ? 1 : -1);

        for (const pawnCol of [col - 1, col + 1]) {
            if (
                pawnRow >= 0 && pawnRow < 8 &&
                pawnCol >= 0 && pawnCol < 8
            ) {
                const piece = position.board[pawnRow][pawnCol];
                if (piece && piece.color === byColor && piece.type === "p") {
                    return true;
                }
            }
        }

        const knightOffsets = [
            [-2, -1], [-2, 1], [-1, -2], [-1, 2],
            [1, -2], [1, 2], [2, -1], [2, 1]
        ];

        for (const [rowOffset, colOffset] of knightOffsets) {
            const targetRow = row + rowOffset;
            const targetCol = col + colOffset;
            if (targetRow < 0 || targetRow > 7 || targetCol < 0 || targetCol > 7) continue;

            const piece = position.board[targetRow][targetCol];
            if (piece && piece.color === byColor && piece.type === "n") return true;
        }

        for (let rowOffset = -1; rowOffset <= 1; rowOffset++) {
            for (let colOffset = -1; colOffset <= 1; colOffset++) {
                if (rowOffset === 0 && colOffset === 0) continue;

                const targetRow = row + rowOffset;
                const targetCol = col + colOffset;
                if (targetRow < 0 || targetRow > 7 || targetCol < 0 || targetCol > 7) continue;

                const piece = position.board[targetRow][targetCol];
                if (piece && piece.color === byColor && piece.type === "k") return true;
            }
        }

        const rays = [
            { row: -1, col: 0, types: ["r", "q"] },
            { row: 1, col: 0, types: ["r", "q"] },
            { row: 0, col: -1, types: ["r", "q"] },
            { row: 0, col: 1, types: ["r", "q"] },
            { row: -1, col: -1, types: ["b", "q"] },
            { row: -1, col: 1, types: ["b", "q"] },
            { row: 1, col: -1, types: ["b", "q"] },
            { row: 1, col: 1, types: ["b", "q"] }
        ];

        for (const ray of rays) {
            let targetRow = row + ray.row;
            let targetCol = col + ray.col;

            while (targetRow >= 0 && targetRow < 8 && targetCol >= 0 && targetCol < 8) {
                const piece = position.board[targetRow][targetCol];
                if (piece) {
                    if (piece.color === byColor && ray.types.includes(piece.type)) return true;
                    break;
                }

                targetRow += ray.row;
                targetCol += ray.col;
            }
        }

        return false;
    }

    function isInCheck(position, color) {
        const king = findKing(position, color);
        return king ? isSquareAttacked(position, king.row, king.col, opposite(color)) : true;
    }

    function opposite(color) {
        return color === "white" ? "black" : "white";
    }

    function addMove(position, moves, row, col, targetRow, targetCol, extra = {}) {
        if (targetRow < 0 || targetRow > 7 || targetCol < 0 || targetCol > 7) return;

        const target = position.board[targetRow][targetCol];
        if (target && target.color === position.board[row][col].color) return;
        if (target && target.type === "k") return;
        moves.push({ fromRow: row, fromCol: col, toRow: targetRow, toCol: targetCol, ...extra });
    }

    function pseudoMoves(position, row, col) {
        const piece = position.board[row][col];
        if (!piece) return [];

        const moves = [];
        const forward = piece.color === "white" ? -1 : 1;

        if (piece.type === "p") {
            const nextRow = row + forward;

            if (nextRow >= 0 && nextRow < 8 && !position.board[nextRow][col]) {
                const promotion = nextRow === 0 || nextRow === 7;
                addMove(position, moves, row, col, nextRow, col, { promotion });

                const startRow = piece.color === "white" ? 6 : 1;
                const doubleRow = row + forward * 2;
                if (row === startRow && !position.board[doubleRow][col]) {
                    addMove(position, moves, row, col, doubleRow, col);
                }
            }

            for (const targetCol of [col - 1, col + 1]) {
                if (targetCol < 0 || targetCol > 7 || nextRow < 0 || nextRow > 7) continue;
                const target = position.board[nextRow][targetCol];

                if (target && target.color !== piece.color && target.type !== "k") {
                    const promotion = nextRow === 0 || nextRow === 7;
                    addMove(position, moves, row, col, nextRow, targetCol, { promotion });
                } else if (
                    position.enPassant &&
                    position.enPassant.row === nextRow &&
                    position.enPassant.col === targetCol
                ) {
                    addMove(position, moves, row, col, nextRow, targetCol, {
                        enPassant: true,
                        promotion: nextRow === 0 || nextRow === 7
                    });
                }
            }
        } else if (piece.type === "n") {
            const offsets = [
                [-2, -1], [-2, 1], [-1, -2], [-1, 2],
                [1, -2], [1, 2], [2, -1], [2, 1]
            ];
            for (const [rowOffset, colOffset] of offsets) {
                addMove(position, moves, row, col, row + rowOffset, col + colOffset);
            }
        } else if (piece.type === "k") {
            for (let rowOffset = -1; rowOffset <= 1; rowOffset++) {
                for (let colOffset = -1; colOffset <= 1; colOffset++) {
                    if (rowOffset !== 0 || colOffset !== 0) {
                        addMove(position, moves, row, col, row + rowOffset, col + colOffset);
                    }
                }
            }

            const homeRow = piece.color === "white" ? 7 : 0;
            if (
                row === homeRow &&
                col === 4 &&
                !piece.moved &&
                !isInCheck(position, piece.color)
            ) {
                for (const side of ["king", "queen"]) {
                    const rookCol = side === "king" ? 7 : 0;
                    const rook = position.board[homeRow][rookCol];
                    const between = side === "king" ? [5, 6] : [1, 2, 3];
                    const transit = side === "king" ? [5, 6] : [3, 2];

                    if (
                        rook && rook.type === "r" && rook.color === piece.color &&
                        !rook.moved &&
                        between.every(pathCol => !position.board[homeRow][pathCol]) &&
                        transit.every(pathCol =>
                            !isSquareAttacked(position, homeRow, pathCol, opposite(piece.color))
                        )
                    ) {
                        moves.push({
                            fromRow: row,
                            fromCol: col,
                            toRow: homeRow,
                            toCol: side === "king" ? 6 : 2,
                            castle: side
                        });
                    }
                }
            }
        } else {
            const rays = [];

            if (piece.type === "r" || piece.type === "q") {
                rays.push([-1, 0], [1, 0], [0, -1], [0, 1]);
            }
            if (piece.type === "b" || piece.type === "q") {
                rays.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
            }

            for (const [rowOffset, colOffset] of rays) {
                let targetRow = row + rowOffset;
                let targetCol = col + colOffset;

                while (targetRow >= 0 && targetRow < 8 && targetCol >= 0 && targetCol < 8) {
                    const target = position.board[targetRow][targetCol];
                    if (target) {
                        if (target.color !== piece.color && target.type !== "k") {
                            moves.push({
                                fromRow: row,
                                fromCol: col,
                                toRow: targetRow,
                                toCol: targetCol
                            });
                        }
                        break;
                    }

                    moves.push({
                        fromRow: row,
                        fromCol: col,
                        toRow: targetRow,
                        toCol: targetCol
                    });
                    targetRow += rowOffset;
                    targetCol += colOffset;
                }
            }
        }

        return moves;
    }

    function applyMove(position, move, promotion = "q") {
        const board = position.board;
        const piece = board[move.fromRow][move.fromCol];
        const isPawn = piece.type === "p";
        const captured = move.enPassant
            ? board[move.fromRow][move.toCol]
            : board[move.toRow][move.toCol];

        if (captured) {
            position.capturedPieces[position.turn].push({ ...captured });
        }

        board[move.fromRow][move.fromCol] = null;

        if (move.enPassant) {
            board[move.fromRow][move.toCol] = null;
        }

        piece.moved = true;
        if (move.promotion) piece.type = promotion;
        board[move.toRow][move.toCol] = piece;

        if (move.castle) {
            const rookFrom = move.castle === "king" ? 7 : 0;
            const rookTo = move.castle === "king" ? 5 : 3;
            const rook = board[move.toRow][rookFrom];
            board[move.toRow][rookFrom] = null;
            rook.moved = true;
            board[move.toRow][rookTo] = rook;
        }

        position.enPassant = null;
        if (isPawn && Math.abs(move.toRow - move.fromRow) === 2) {
            position.enPassant = {
                row: (move.fromRow + move.toRow) / 2,
                col: move.fromCol
            };
        }

        position.halfmoveClock = isPawn || captured
            ? 0
            : position.halfmoveClock + 1;
        position.turn = opposite(position.turn);
    }

    function legalMoves(position, row, col) {
        const piece = position.board[row][col];
        if (!piece || piece.color !== position.turn) return [];

        return pseudoMoves(position, row, col).filter(move => {
            const testPosition = cloneState(position);
            applyMove(testPosition, move);
            return !isInCheck(testPosition, piece.color);
        });
    }

    function allLegalMoves(position, color) {
        const moves = [];
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const piece = position.board[row][col];
                if (piece && piece.color === color) {
                    moves.push(...legalMoves(position, row, col));
                }
            }
        }
        return moves;
    }

    function positionKey(position) {
        const placement = position.board.map(row =>
            row.map(piece => piece ? `${piece.color[0]}${piece.type}` : "--").join("")
        ).join("/");
        const rights = ["white", "black"].map(color => {
            const row = color === "white" ? 7 : 0;
            const king = position.board[row][4];
            if (!king || king.type !== "k" || king.color !== color || king.moved) return "";
            return [0, 7].map(col => {
                const rook = position.board[row][col];
                return rook && rook.type === "r" && rook.color === color && !rook.moved
                    ? (color === "white" ? "KQ"[col === 7 ? 0 : 1] : "kq"[col === 7 ? 0 : 1])
                    : "";
            }).join("");
        }).join("");
        const enPassant = position.enPassant
            ? `${position.enPassant.row},${position.enPassant.col}`
            : "-";
        return `${placement} ${position.turn} ${rights || "-"} ${enPassant}`;
    }

    function insufficientMaterial() {
        const material = state.board.flat().filter(piece => piece && piece.type !== "k");
        if (material.length === 0) return true;
        if (material.length === 1 && ["b", "n"].includes(material[0].type)) return true;

        return material.length > 0 &&
            material.every(piece => piece.type === "b") &&
            new Set(state.board.flatMap((row, rowIndex) =>
                row.map((piece, colIndex) =>
                    piece && piece.type === "b" ? (rowIndex + colIndex) % 2 : null
                ).filter(squareColor => squareColor !== null)
            )).size === 1;
    }

    function squareName(row, col) {
        return `${"abcdefgh"[col]}${8 - row}`;
    }

    function render() {
        const checkedKing = isInCheck(state, state.turn)
            ? findKing(state, state.turn)
            : null;
        boardElement.innerHTML = "";

        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const square = document.createElement("button");
                const piece = state.board[row][col];
                const selectedSquare = selected && selected.row === row && selected.col === col;
                const legalTarget = selected && selected.moves.find(move =>
                    move.toRow === row && move.toCol === col
                );

                square.type = "button";
                square.className = `chess-square ${(row + col) % 2 ? "dark" : "light"}`;
                square.dataset.square = squareName(row, col);
                square.setAttribute("role", "gridcell");
                square.setAttribute(
                    "aria-label",
                    `${squareName(row, col)}${piece ? ` ${piece.color === "white" ? "weisse" : "schwarze"} ${pieceName(piece.type)}` : ""}`
                );

                if (piece) square.textContent = chessGlyphs[piece.color][piece.type];
                if (selectedSquare) square.classList.add("selected");
                if (legalTarget) {
                    square.classList.add(state.board[row][col] ? "legal-capture" : "legal-target");
                }
                if (
                    lastMove &&
                    (
                        (lastMove.fromRow === row && lastMove.fromCol === col) ||
                        (lastMove.toRow === row && lastMove.toCol === col)
                    )
                ) {
                    square.classList.add("last-move");
                }
                if (checkedKing && checkedKing.row === row && checkedKing.col === col) {
                    square.classList.add("in-check");
                }

                boardElement.appendChild(square);
            }
        }

        renderCaptures();
    }

    function renderCaptures() {
        const captureLists = [
            { element: whiteCapturesElement, pieces: state.capturedPieces.white },
            { element: blackCapturesElement, pieces: state.capturedPieces.black }
        ];

        captureLists.forEach(({ element, pieces }) => {
            element.innerHTML = "";

            if (pieces.length === 0) {
                element.textContent = "Noch keine Figuren geschlagen";
                return;
            }

            pieces.forEach(piece => {
                const capturedPiece = document.createElement("span");
                const colorName = piece.color === "white" ? "Weisse" : "Schwarze";
                capturedPiece.className = `chess-captured-piece ${piece.color}`;
                capturedPiece.textContent = chessGlyphs[piece.color][piece.type];
                capturedPiece.title = `${colorName} ${pieceName(piece.type)}`;
                capturedPiece.setAttribute("aria-label", capturedPiece.title);
                element.appendChild(capturedPiece);
            });
        });
    }

    function pieceName(type) {
        return {
            k: "König", q: "Dame", r: "Turm",
            b: "Läufer", n: "Springer", p: "Bauer"
        }[type];
    }

    function updateStatus() {
        const checked = isInCheck(state, state.turn);
        const moves = allLegalMoves(state, state.turn);

        if (moves.length === 0) {
            if (checked) {
                statusElement.textContent =
                    `Schachmatt! ${state.turn === "white" ? "Schwarze" : "Weisse"} gewinnt.`;
            } else {
                statusElement.textContent = "Patt – unentschieden.";
            }
            chessActive = false;
            return;
        }

        if (state.halfmoveClock >= 100) {
            statusElement.textContent = "Remis durch die 50-Züge-Regel.";
            chessActive = false;
            return;
        }

        if (state.positionCounts[positionKey(state)] >= 3) {
            statusElement.textContent = "Remis durch dreifache Stellungswiederholung.";
            chessActive = false;
            return;
        }

        if (insufficientMaterial()) {
            statusElement.textContent = "Remis wegen unzureichendem Material.";
            chessActive = false;
            return;
        }

        statusElement.textContent =
            `${state.turn === "white" ? "Weisse" : "Schwarze"} ist am Zug${checked ? " – Schach!" : ""}`;
    }

    boardElement.addEventListener("click", event => {
        if (!chessActive) return;

        const square = event.target.closest(".chess-square");
        if (!square || !boardElement.contains(square)) return;

        const row = 8 - Number(square.dataset.square[1]);
        const col = "abcdefgh".indexOf(square.dataset.square[0]);
        const targetMove = selected && selected.moves.find(move =>
            move.toRow === row && move.toCol === col
        );

        if (targetMove) {
            const move = { ...targetMove };
            applyMove(state, move, promotionElement.value);
            lastMove = move;
            selected = null;

            const key = positionKey(state);
            state.positionCounts[key] = (state.positionCounts[key] || 0) + 1;

            updateStatus();
            render();
            return;
        }

        const piece = state.board[row][col];
        if (piece && piece.color === state.turn) {
            selected = { row, col, moves: legalMoves(state, row, col) };
        } else {
            selected = null;
        }

        render();
    });

    restartButton.addEventListener("click", newGame);
    newGame();
}

function stopChess() {
    chessActive = false;
}
