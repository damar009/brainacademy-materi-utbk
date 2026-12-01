document.addEventListener("DOMContentLoaded", async () => {
    const materiContainer = document.getElementById("materi-container");
    const questionText = document.getElementById("question-text");
    const optionsContainer = document.getElementById("options-container");
    const scoreTracking = document.getElementById("score-tracking");
    const timerEl = document.getElementById("timer");

    let currentQuestion = 0;
    let timerInterval = null;
    let selectedAnswers = [];
    let isReviewMode = false;
    let quizData = null;
    let timeLeft = 120;

    async function loadData() {
        const res = await fetch("materi.json");
        return await res.json();
    }

    function renderMateriCard(item) {
        let body = "";

        item.isi.forEach((part) => {
            if (typeof part === "string") {
                body += `<p>${part}</p>`;
            } else if (part.type === "list") {
                body += `<ul>${part.items.map((it) => `<li>${it}</li>`).join("")}</ul>`;
            } else if (part.type === "contoh") {
                body += `<div class="contoh-box">${part.content}</div>`;
            } else if (part.type === "note") {
                body += `<div class="note-box">${part.content}</div>`;
            }
        });

        if (item.tipe === "table") {
            body += `
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                ${item.table.headers.map(h => `<th>${h}</th>`).join("")}
                            </tr>
                        </thead>
                        <tbody>
                            ${item.table.rows.map(row => `<tr>${row.map(col => `<td>${col}</td>`).join("")}</tr>`).join("")}
                        </tbody>
                    </table>
                </div>
            `;
        }

        if (item.tipe === "grid") {
            body += `
                <div class="grid-3">
                    ${item.grid.map(card => `
                        <div class="method-card">
                            <h3>${card.title}</h3>
                            <div class="premis-box">${card.content}</div>
                        </div>
                    `).join("")}
                </div>
            `;
        }

        return `
            <section class="card-materi">
                <h2><i class="fa-solid ${item.icon}"></i> ${item.judul}</h2>
                ${body}
            </section>
        `;
    }

    function clearOptions() {
        optionsContainer.innerHTML = "";
    }

    function renderNavigation() {
        const nav = document.createElement("div");
        nav.className = "quiz-nav";

        const prevBtn = document.createElement("button");
        prevBtn.className = "nav-btn";
        prevBtn.type = "button";
        prevBtn.textContent = "Previous";
        prevBtn.disabled = currentQuestion === 0;
        prevBtn.addEventListener("click", () => {
            if (currentQuestion > 0) {
                currentQuestion--;
                renderCurrent();
            }
        });

        const nextBtn = document.createElement("button");
        nextBtn.className = "nav-btn";
        nextBtn.type = "button";
        nextBtn.textContent = currentQuestion === quizData.questions.length - 1 ? "Selesai" : "Next";
        nextBtn.addEventListener("click", () => {
            if (currentQuestion < quizData.questions.length - 1) {
                currentQuestion++;
                renderCurrent();
            } else {
                finishQuiz();
            }
        });

        nav.appendChild(prevBtn);
        nav.appendChild(nextBtn);
        optionsContainer.appendChild(nav);
    }

    function renderQuestion() {
        const q = quizData.questions[currentQuestion];
        questionText.textContent = q.question;
        clearOptions();

        q.options.forEach((option, index) => {
            const btn = document.createElement("button");
            btn.className = "option-btn";
            btn.type = "button";
            btn.textContent = option;

            btn.addEventListener("click", () => {
                if (isReviewMode) return;
                selectedAnswers[currentQuestion] = index;
                renderQuestion();
            });

            if (isReviewMode) {
                btn.disabled = true;
                if (index === q.answer) btn.classList.add("correct-choice");
                if (index === selectedAnswers[currentQuestion] && index !== q.answer) btn.classList.add("wrong-choice");
            } else if (selectedAnswers[currentQuestion] === index) {
                btn.classList.add("selected-choice");
            }

            optionsContainer.appendChild(btn);
        });

        renderNavigation();
        scoreTracking.textContent = isReviewMode
            ? `Review Soal ${currentQuestion + 1} dari ${quizData.questions.length}`
            : `Soal ${currentQuestion + 1} dari ${quizData.questions.length}`;

        if (window.MathJax?.typesetPromise) {
            MathJax.typesetPromise([materiContainer, questionText, optionsContainer]);
        }
    }

    function renderCurrent() {
        renderQuestion();
    }

    function finishQuiz() {
        questionText.textContent = "Kuis selesai. Terima kasih sudah mengerjakan!";
        clearOptions();

        const reviewBtn = document.createElement("button");
        reviewBtn.className = "nav-btn";
        reviewBtn.type = "button";
        reviewBtn.textContent = "Lihat ulang soal dan jawaban";
        reviewBtn.addEventListener("click", () => {
            currentQuestion = 0;
            isReviewMode = true;
            renderQuestion();
        });

        optionsContainer.appendChild(reviewBtn);
        scoreTracking.textContent = `Selesai ${quizData.questions.length} soal`;
        clearInterval(timerInterval);
    }

    function updateTimer() {
        const minutes = String(Math.floor(timeLeft / 60)).padStart(2, "0");
        const seconds = String(timeLeft % 60).padStart(2, "0");
        timerEl.textContent = `${minutes}:${seconds}`;

        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            questionText.textContent = "Waktu habis!";
            clearOptions();
            return;
        }
        timeLeft--;
    }

    const data = await loadData();
    materiContainer.innerHTML = data.materi.map(renderMateriCard).join("");
    quizData = data.quiz;
    timeLeft = quizData.timerSeconds;

    document.querySelector(".quiz-title-badge").innerHTML = `<i class="fa-solid fa-lightbulb"></i> ${quizData.title}`;
    document.querySelector(".sub-info").textContent = quizData.subInfo;
    timerEl.textContent = "00:00";

    if (window.MathJax?.typesetPromise) {
        MathJax.typesetPromise([materiContainer]);
    }

    renderQuestion();
    updateTimer();
    timerInterval = setInterval(updateTimer, 1000);
});