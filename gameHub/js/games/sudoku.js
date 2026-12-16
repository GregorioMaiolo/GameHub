let sudokuActive = false;
let sudokuKeyHandler = null;

const sudokuDigits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function initSudoku() {
    const gameElement = document.getElementById("sudokuGame");

    if (!gameElement) {
        throw new Error("Sudoku game container not found.");
    }

    stopSudoku();

    gameElement.innerHTML = `
        <section class="sudoku-game" aria-label="Sudoku">
            <header class="sudoku-header">
                <div>
                    <h2>Sudoku</h2>
                    <p id="sudokuStatus" aria-live="polite"></p>
                </div>
                <div class="sudoku-game-options">
                    <label for="sudokuDifficulty">Schwierigkeit</label>
                    <select id="sudokuDifficulty">
                        <option value="easy">Leicht</option>
                        <option value="medium" selected>Mittel</option>
                        <option value="hard">Schwer</option>
                    </select>
                    <button id="sudokuNewGame" type="button">Neues Sudoku</button>
                </div>
            </header>
            <div class="sudoku-layout">
                <div id="sudokuGrid" class="sudoku-grid" role="grid" aria-label="Sudoku-Gitter"></div>
                <aside class="sudoku-tools">
                    <h3>Zahlen</h3>
                    <div class="sudoku-keypad" aria-label="Zahlen auswählen">
                        ${sudokuDigits.map(digit =>
                            `<button type="button" data-digit="${digit}" aria-label="${digit}">${digit}</button>`
                        ).join("")}
                        <button type="button" class="sudoku-clear" data-clear aria-label="Feld löschen">⌫</button>
                    </div>
                    <button id="sudokuCheck" class="sudoku-check" type="button">Lösung prüfen</button>
                    <p class="sudoku-hint">Wähle ein freies Feld und danach eine Zahl. Mit den Pfeiltasten wechselst du das Feld.</p>
                </aside>
            </div>
        </section>
    `;

    const gridElement = gameElement.querySelector("#sudokuGrid");
    const statusElement = gameElement.querySelector("#sudokuStatus");
    const difficultyElement = gameElement.querySelector("#sudokuDifficulty");
    const newGameButton = gameElement.querySelector("#sudokuNewGame");
    const checkButton = gameElement.querySelector("#sudokuCheck");
    const keypadElement = gameElement.querySelector(".sudoku-keypad");

    let puzzle;
    let solution;
    let values;
    let selectedCell = null;
    let checkedMistakes = false;
    let finished = false;
    sudokuActive = true;

    function shuffle(items) {
        const shuffled = [...items];

        for (let index = shuffled.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
        }

        return shuffled;
    }

    function generateSolution() {
        const bands = shuffle([0, 1, 2]);
        const stacks = shuffle([0, 1, 2]);
        const rows = bands.flatMap(band =>
            shuffle([0, 1, 2]).map(row => band * 3 + row)
        );
        const columns = stacks.flatMap(stack =>
            shuffle([0, 1, 2]).map(column => stack * 3 + column)
        );
        const digits = shuffle(sudokuDigits);
        const transpose = Math.random() < 0.5;

        return rows.map(row => columns.map(column => {
            const patternRow = transpose ? column : row;
            const patternColumn = transpose ? row : column;
            const pattern = (patternRow * 3 + Math.floor(patternRow / 3) + patternColumn) % 9;
            return digits[pattern];
        }));
    }

    function candidates(board, row, column) {
        const used = new Set();
        const boxRow = Math.floor(row / 3) * 3;
        const boxColumn = Math.floor(column / 3) * 3;

        for (let index = 0; index < 9; index++) {
            used.add(board[row][index]);
            used.add(board[index][column]);
            used.add(board[boxRow + Math.floor(index / 3)][boxColumn + index % 3]);
        }

        return sudokuDigits.filter(digit => !used.has(digit));
    }

    function countSolutions(board, limit = 2) {
        let solutionCount = 0;

        function search() {
            if (solutionCount >= limit) return;

            let bestCell = null;
            let bestCandidates = null;

            for (let row = 0; row < 9; row++) {
                for (let column = 0; column < 9; column++) {
                    if (board[row][column] !== 0) continue;

                    const available = candidates(board, row, column);
                    if (available.length === 0) return;
                    if (!bestCandidates || available.length < bestCandidates.length) {
                        bestCell = { row, column };
                        bestCandidates = available;
                        if (available.length === 1) break;
                    }
                }

                if (bestCandidates && bestCandidates.length === 1) break;
            }

            if (!bestCell) {
                solutionCount++;
                return;
            }

            for (const digit of bestCandidates) {
                board[bestCell.row][bestCell.column] = digit;
                search();
                board[bestCell.row][bestCell.column] = 0;
                if (solutionCount >= limit) return;
            }
        }

        search();
        return solutionCount;
    }

    function createPuzzle(difficulty) {
        const complete = generateSolution();
        const board = complete.map(row => [...row]);
        const blanksByDifficulty = { easy: 36, medium: 45, hard: 52 };
        let removed = 0;

        for (const index of shuffle(Array.from({ length: 81 }, (_, cell) => cell))) {
            if (removed >= blanksByDifficulty[difficulty]) break;

            const row = Math.floor(index / 9);
            const column = index % 9;
            const digit = board[row][column];
            board[row][column] = 0;

            if (countSolutions(board) === 1) {
                removed++;
            } else {
                board[row][column] = digit;
            }
        }

        return { puzzle: board, solution: complete };
    }

    function addConflicts(groups, conflicts) {
        groups.forEach(group => {
            const positionsByDigit = new Map();

            group.forEach(index => {
                const digit = values[Math.floor(index / 9)][index % 9];
                if (digit === 0) return;

                if (!positionsByDigit.has(digit)) positionsByDigit.set(digit, []);
                positionsByDigit.get(digit).push(index);
            });

            positionsByDigit.forEach(positions => {
                if (positions.length > 1) positions.forEach(index => conflicts.add(index));
            });
        });
    }

    function findConflicts() {
        const conflicts = new Set();
        const rows = Array.from({ length: 9 }, (_, row) =>
            Array.from({ length: 9 }, (_, column) => row * 9 + column)
        );
        const columns = Array.from({ length: 9 }, (_, column) =>
            Array.from({ length: 9 }, (_, row) => row * 9 + column)
        );
        const boxes = [];

        for (let boxRow = 0; boxRow < 3; boxRow++) {
            for (let boxColumn = 0; boxColumn < 3; boxColumn++) {
                boxes.push(Array.from({ length: 9 }, (_, index) =>
                    (boxRow * 3 + Math.floor(index / 3)) * 9 +
                    boxColumn * 3 + index % 3
                ));
            }
        }

        addConflicts([...rows, ...columns, ...boxes], conflicts);
        return conflicts;
    }

    function render() {
        const conflicts = findConflicts();
        const currentDigit = selectedCell === null
            ? 0
            : values[Math.floor(selectedCell / 9)][selectedCell % 9];

        gridElement.innerHTML = "";

        for (let row = 0; row < 9; row++) {
            for (let column = 0; column < 9; column++) {
                const index = row * 9 + column;
                const digit = values[row][column];
                const cell = document.createElement("button");
                const sameGroup = selectedCell !== null && (
                    Math.floor(selectedCell / 9) === row ||
                    selectedCell % 9 === column ||
                    (
                        Math.floor(Math.floor(selectedCell / 9) / 3) === Math.floor(row / 3) &&
                        Math.floor((selectedCell % 9) / 3) === Math.floor(column / 3)
                    )
                );

                cell.type = "button";
                cell.className = "sudoku-cell";
                cell.dataset.index = index;
                cell.setAttribute("role", "gridcell");
                cell.textContent = digit || "";
                cell.setAttribute(
                    "aria-label",
                    `Zeile ${row + 1}, Spalte ${column + 1}${digit ? `, ${digit}` : ", leer"}${puzzle[row][column] ? ", vorgegeben" : ""}`
                );
                cell.setAttribute("aria-pressed", String(selectedCell === index));

                if (puzzle[row][column] !== 0) {
                    cell.classList.add("sudoku-given");
                }
                if (column % 3 === 0) cell.classList.add("sudoku-block-left");
                if (column % 3 === 2) cell.classList.add("sudoku-block-right");
                if (row % 3 === 0) cell.classList.add("sudoku-block-top");
                if (row % 3 === 2) cell.classList.add("sudoku-block-bottom");
                if (sameGroup) cell.classList.add("sudoku-related");
                if (selectedCell === index) cell.classList.add("sudoku-selected");
                if (digit !== 0 && currentDigit === digit) cell.classList.add("sudoku-same-number");
                if (conflicts.has(index)) cell.classList.add("sudoku-conflict");
                if (
                    checkedMistakes &&
                    digit !== 0 &&
                    digit !== solution[row][column]
                ) {
                    cell.classList.add("sudoku-incorrect");
                }

                gridElement.appendChild(cell);
            }
        }

        if (selectedCell !== null) {
            gridElement.querySelector(`[data-index="${selectedCell}"]`).focus();
        }
    }

    function updateStatus(message) {
        if (message) {
            statusElement.textContent = message;
            return;
        }

        const filled = values.flat().filter(digit => digit !== 0).length;
        statusElement.textContent = `${81 - filled} Felder offen`;
    }

    function checkCompletion() {
        if (values.every((row, rowIndex) =>
            row.every((digit, columnIndex) => digit === solution[rowIndex][columnIndex])
        )) {
            finished = true;
            statusElement.textContent = "Sudoku gelöst! Gut gemacht.";
            render();
            return true;
        }

        return false;
    }

    function enterDigit(digit) {
        if (!sudokuActive || finished) return;

        if (selectedCell === null) {
            updateStatus("Wähle zuerst ein freies Feld.");
            return;
        }

        const row = Math.floor(selectedCell / 9);
        const column = selectedCell % 9;
        if (puzzle[row][column] !== 0) return;

        values[row][column] = digit;
        checkedMistakes = false;
        render();

        if (!checkCompletion()) {
            const conflicts = findConflicts();
            if (conflicts.has(selectedCell)) {
                updateStatus("Diese Zahl kommt in der Zeile, Spalte oder im Block doppelt vor.");
            } else {
                updateStatus();
            }
        }
    }

    function startNewPuzzle() {
        const generated = createPuzzle(difficultyElement.value);
        puzzle = generated.puzzle;
        solution = generated.solution;
        values = puzzle.map(row => [...row]);
        selectedCell = null;
        checkedMistakes = false;
        finished = false;
        render();
        updateStatus();
    }

    function checkPuzzle() {
        if (checkCompletion()) return;

        checkedMistakes = true;
        render();

        const wrongCount = values.reduce((total, row, rowIndex) =>
            total + row.reduce((rowTotal, digit, columnIndex) =>
                rowTotal + (digit !== 0 && digit !== solution[rowIndex][columnIndex] ? 1 : 0), 0
            ), 0
        );

        if (wrongCount > 0) {
            updateStatus(`${wrongCount} falsche Zahl${wrongCount === 1 ? "" : "en"} rot markiert.`);
        } else {
            updateStatus("Alle eingetragenen Zahlen sind richtig.");
        }
    }

    gridElement.addEventListener("click", event => {
        const cell = event.target.closest(".sudoku-cell");
        if (!cell || !gridElement.contains(cell) || finished) return;

        selectedCell = Number(cell.dataset.index);
        render();
    });

    keypadElement.addEventListener("click", event => {
        const digitButton = event.target.closest("[data-digit]");
        if (digitButton) {
            enterDigit(Number(digitButton.dataset.digit));
        } else if (event.target.closest("[data-clear]")) {
            enterDigit(0);
        }
    });

    function handleKey(event) {
        if (
            !sudokuActive ||
            selectedCell === null ||
            event.target.matches("input, select, textarea")
        ) {
            return;
        }

        if (/^[1-9]$/.test(event.key)) {
            event.preventDefault();
            enterDigit(Number(event.key));
        } else if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
            event.preventDefault();
            enterDigit(0);
        } else if (event.key.startsWith("Arrow")) {
            const row = Math.floor(selectedCell / 9);
            const column = selectedCell % 9;
            const rowOffset = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
            const columnOffset = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;

            event.preventDefault();
            selectedCell =
                Math.max(0, Math.min(8, row + rowOffset)) * 9 +
                Math.max(0, Math.min(8, column + columnOffset));
            render();
        }
    }

    sudokuKeyHandler = handleKey;
    document.addEventListener("keydown", sudokuKeyHandler);
    newGameButton.addEventListener("click", startNewPuzzle);
    checkButton.addEventListener("click", checkPuzzle);
    startNewPuzzle();
}

function stopSudoku() {
    sudokuActive = false;
    if (sudokuKeyHandler) {
        document.removeEventListener("keydown", sudokuKeyHandler);
        sudokuKeyHandler = null;
    }
}
