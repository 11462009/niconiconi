document.addEventListener("DOMContentLoaded", () => {
  const checkboxes = document.querySelectorAll('.check-item input[type="checkbox"]');

  checkboxes.forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      const item = checkbox.closest(".check-item");
      item.style.opacity = checkbox.checked ? "0.96" : "1";
    });
  });

  const input = document.querySelector("#guess");
  const guessButton = document.querySelector("#guess-button");
  const resetButton = document.querySelector("#reset-button");
  const rangeText = document.querySelector("#range");
  const message = document.querySelector("#message");
  const attemptText = document.querySelector("#attempts");

  let answer = 0;
  let lower = 1;
  let upper = 100;
  let attempts = 0;
  let finished = false;

  function renderGame() {
    rangeText.textContent = `${lower} ～ ${upper}`;
    attemptText.textContent = `已猜 ${attempts} 次`;
  }

  function initializeGame() {
    answer = Math.floor(Math.random() * 100) + 1;
    lower = 1;
    upper = 100;
    attempts = 0;
    finished = false;
    input.value = "";
    input.disabled = false;
    guessButton.disabled = false;
    message.textContent = "請輸入第一個數字";
    message.className = "game-message";
    renderGame();
  }

  function checkGuess() {
    if (finished || !input) return;

    const value = Number(input.value);

    if (!Number.isInteger(value) || value < lower || value > upper) {
      message.textContent = `請輸入 ${lower} 到 ${upper} 之間的整數`;
      message.className = "game-message error";
      input.value = "";
      return;
    }

    attempts += 1;

    if (value === answer) {
      message.textContent = `恭喜你猜對了！答案是 ${answer}`;
      message.className = "game-message success";
      finished = true;
      input.disabled = true;
      guessButton.disabled = true;
      renderGame();
      return;
    }

    if (value < answer) {
      lower = value + 1;
      message.textContent = `比 ${value} 大`;
    } else {
      upper = value - 1;
      message.textContent = `比 ${value} 小`;
    }

    if (lower > upper) {
      message.textContent = `範圍已用盡，答案是 ${answer}`;
      message.className = "game-message error";
      finished = true;
      input.disabled = true;
      guessButton.disabled = true;
    }

    input.value = "";
    renderGame();
  }

  guessButton.addEventListener("click", checkGuess);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      checkGuess();
    }
  });
  resetButton.addEventListener("click", initializeGame);

  initializeGame();
});
