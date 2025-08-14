// --- FINAL UPGRADED SCRIPT.JS WITH MULTI-SELECT ---
document.addEventListener("DOMContentLoaded", () => {
   const API_URL = process.env.API_URL || "http://localhost:3001/api";
   const GRID_COLS = 12;
   const GRID_ROWS = 8;

   let authToken = null;
   let currentUser = null;
   let uploadedFile = null;
   let selectedWells = []; // NEW: Array to store {row, col} of selected wells

   // --- Element References ---
   const authContainer = document.getElementById("auth-container");
   const authForms = document.getElementById("auth-forms");
   const appCore = document.getElementById("app-core");
   const imageLoader = document.getElementById("image-loader");
   const analysisSection = document.getElementById("analysis-section");
   const originalImage = document.getElementById("original-image");
   const overlayCanvas = document.getElementById("overlay-canvas");
   const resultsSummary = document.getElementById("results-summary");
   const historyList = document.getElementById("history-list");
   const runAnalysisBtn = document.getElementById("run-analysis-btn"); // NEW
   const clearSelectionBtn = document.getElementById("clear-selection-btn"); // NEW

   // --- NEW Event Listeners for new buttons ---
   runAnalysisBtn.addEventListener("click", handleRunAnalysis);
   clearSelectionBtn.addEventListener("click", handleClearSelection);

   // --- Authentication (No Changes) ---
   function updateLoginState() {
      authToken = localStorage.getItem("token");
      currentUser = localStorage.getItem("username");
      authForms.innerHTML = "";
      authForms.classList.add("hidden");
      if (authToken && currentUser) {
         authContainer.innerHTML = `<span>Welcome, <strong>${currentUser}</strong>!</span><button id="logout-btn">Logout</button>`;
         appCore.classList.remove("hidden");
         document
            .getElementById("logout-btn")
            .addEventListener("click", logout);
         fetchHistory();
      } else {
         authContainer.innerHTML = `<button id="show-login-btn">Login</button><button id="show-register-btn">Register</button>`;
         appCore.classList.add("hidden");
         document
            .getElementById("show-login-btn")
            .addEventListener("click", () => renderAuthForm("login"));
         document
            .getElementById("show-register-btn")
            .addEventListener("click", () => renderAuthForm("register"));
      }
   }
   function renderAuthForm(type) {
      authForms.classList.remove("hidden");
      const formHTML = `<div class="step-card auth-form"><h3>${
         type === "login" ? "Login" : "Register"
      }</h3><input type="text" id="${type}-username" placeholder="Username" required><input type="password" id="${type}-password" placeholder="Password" required><button id="${type}-submit-btn">${
         type === "login" ? "Login" : "Register"
      }</button></div>`;
      authForms.innerHTML = formHTML;
      document
         .getElementById(`${type}-submit-btn`)
         .addEventListener(
            "click",
            type === "login" ? handleLogin : handleRegister
         );
   }
   async function handleRegister() {
      const u = document.getElementById("register-username").value;
      const p = document.getElementById("register-password").value;
      try {
         const res = await fetch(`${API_URL}/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: u, password: p }),
         });
         const data = await res.json();
         if (!res.ok) throw new Error(data.message);
         alert("Registration successful! Please log in.");
         renderAuthForm("login");
      } catch (err) {
         alert(`Error: ${err.message}`);
      }
   }
   async function handleLogin() {
      const u = document.getElementById("login-username").value;
      const p = document.getElementById("login-password").value;
      try {
         const res = await fetch(`${API_URL}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: u, password: p }),
         });
         const data = await res.json();
         if (!res.ok) throw new Error(data.message);
         localStorage.setItem("token", data.accessToken);
         localStorage.setItem("username", data.username);
         updateLoginState();
      } catch (err) {
         alert(`Error: ${err.message}`);
      }
   }
   function logout() {
      localStorage.removeItem("token");
      localStorage.removeItem("username");
      authToken = null;
      currentUser = null;
      updateLoginState();
      analysisSection.classList.add("hidden");
      imageLoader.value = "";
   }

   // --- File Upload and Setup ---
   imageLoader.addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length > 0) {
         uploadedFile = e.target.files[0];
         const reader = new FileReader();
         reader.onload = (event) => {
            originalImage.src = event.target.result;
            analysisSection.classList.remove("hidden");
            handleClearSelection(); // Clear previous results and selections
            originalImage.onload = () => {
               overlayCanvas.width = originalImage.clientWidth;
               overlayCanvas.height = originalImage.clientHeight;
               originalImage.addEventListener("click", handleWellSelection); // Attach new handler
            };
         };
         reader.readAsDataURL(uploadedFile);
      }
   });

   // --- UPGRADED: Core Analysis Logic ---

   // NEW: Handles selecting and deselecting wells
   function handleWellSelection(e) {
      const rect = e.target.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const cellWidth = overlayCanvas.width / GRID_COLS;
      const cellHeight = overlayCanvas.height / GRID_ROWS;
      const clickedCol = Math.floor(x / cellWidth);
      const clickedRow = Math.floor(y / cellHeight);

      // Check if the well is already selected
      const selectedIndex = selectedWells.findIndex(
         (well) => well.row === clickedRow && well.col === clickedCol
      );

      if (selectedIndex > -1) {
         // If already selected, remove it (deselect)
         selectedWells.splice(selectedIndex, 1);
      } else {
         // If not selected, add it
         selectedWells.push({ row: clickedRow, col: clickedCol });
      }

      drawSelectionOverlay(); // Redraw the blue selection borders
   }

   // NEW: Draws the blue borders on selected wells
   function drawSelectionOverlay() {
      const ctx = overlayCanvas.getContext("2d");
      ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
      ctx.strokeStyle = "rgba(0, 123, 255, 0.9)"; // Bright blue
      ctx.lineWidth = 4;

      const cellWidth = overlayCanvas.width / GRID_COLS;
      const cellHeight = overlayCanvas.height / GRID_ROWS;

      selectedWells.forEach((well) => {
         ctx.strokeRect(
            well.col * cellWidth,
            well.row * cellHeight,
            cellWidth,
            cellHeight
         );
      });
   }

   // NEW: Clears selections and resets the view
   function handleClearSelection() {
      selectedWells = [];
      const ctx = overlayCanvas.getContext("2d");
      ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
      resultsSummary.innerHTML =
         '<p>Select one or more baseline wells and click "Analyze".</p>';
   }

   // NEW: Runs when the "Analyze" button is clicked
   async function handleRunAnalysis() {
      if (selectedWells.length === 0) {
         return alert(
            "Please select at least one baseline well before analyzing."
         );
      }
      if (!uploadedFile) {
         return alert("Please upload an image first.");
      }

      // --- Calculate Average Baseline Color ---
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = originalImage.naturalWidth;
      tempCanvas.height = originalImage.naturalHeight;
      const tempCtx = tempCanvas.getContext("2d");
      tempCtx.drawImage(originalImage, 0, 0);

      let baselineColors = [];
      for (const well of selectedWells) {
         const x = well.col * (originalImage.naturalWidth / GRID_COLS);
         const y = well.row * (originalImage.naturalHeight / GRID_ROWS);
         const w = originalImage.naturalWidth / GRID_COLS;
         const h = originalImage.naturalHeight / GRID_ROWS;
         const imageData = tempCtx.getImageData(x, y, w, h);
         baselineColors.push(getAverageColor(imageData.data));
      }
      const averagedBaseline = getAverageColor(
         baselineColors.flatMap((c) => [c.r, c.g, c.b, 255])
      ); // A bit of a trick to reuse the function

      // --- Run the main analysis with the new baseline ---
      await runComparison(averagedBaseline, tempCtx);
   }

   // MODIFIED: This function now only does the comparison part
   async function runComparison(baselineColor, tempCtx) {
      const cellWidth = overlayCanvas.width / GRID_COLS;
      const cellHeight = overlayCanvas.height / GRID_ROWS;
      let analysisResults = [];

      for (let row = 0; row < GRID_ROWS; row++) {
         for (let col = 0; col < GRID_COLS; col++) {
            const x = col * (originalImage.naturalWidth / GRID_COLS);
            const y = row * (originalImage.naturalHeight / GRID_ROWS);
            const w = originalImage.naturalWidth / GRID_COLS;
            const h = originalImage.naturalHeight / GRID_ROWS;
            const imageData = tempCtx.getImageData(x, y, w, h);
            const avgColor = getAverageColor(imageData.data);
            const deviation = getColorDifference(baselineColor, avgColor);
            const status = getStatus(deviation);

            analysisResults.push({
               well: `${String.fromCharCode(65 + row)}${col + 1}`,
               deviation,
               status,
            });
            drawResultHighlight(
               col * cellWidth,
               row * cellHeight,
               cellWidth,
               cellHeight,
               deviation
            );
         }
      }
      renderResultsTable(analysisResults, baselineColor);

      // --- Save to backend ---
      const summaryForDb = JSON.stringify({
         baseline: baselineColor,
         topDeviations: analysisResults
            .sort((a, b) => b.deviation - a.deviation)
            .slice(0, 5),
      });
      const formData = new FormData();
      formData.append("image", uploadedFile);
      formData.append("summary", summaryForDb);
      formData.append("timestamp", new Date().toISOString());
      try {
         const res = await fetch(`${API_URL}/analyze`, {
            method: "POST",
            headers: { Authorization: `Bearer ${authToken}` },
            body: formData,
         });
         if (!res.ok) {
            const errData = await res.json();
            throw new Error(errData.message);
         }
         fetchHistory();
      } catch (err) {
         console.error("Save Error:", err);
         alert(`Could not save analysis: ${err.message}`);
      }
   }

   // --- Helper Functions (some are new or modified) ---
   function getAverageColor(data) {
      let r = 0,
         g = 0,
         b = 0;
      for (let i = 0; i < data.length; i += 4) {
         r += data[i];
         g += data[i + 1];
         b += data[i + 2];
      }
      const count = data.length / 4;
      return {
         r: Math.round(r / count),
         g: Math.round(g / count),
         b: Math.round(b / count),
      };
   }
   function getColorDifference(c1, c2) {
      return Math.min(
         100,
         Math.sqrt(
            Math.pow(c1.r - c2.r, 2) +
               Math.pow(c1.g - c2.g, 2) +
               Math.pow(c1.b - c2.b, 2)
         ) / 4.41
      );
   }
   function getStatus(deviation) {
      if (deviation > 30) return "HIGH";
      if (deviation > 15) return "MEDIUM";
      if (deviation > 5) return "LOW";
      return "NONE";
   }
   function getStatusClass(status) {
      if (status === "HIGH") return "deviation-high";
      if (status === "MEDIUM") return "deviation-medium";
      if (status === "LOW") return "deviation-low";
      return "";
   }

   // RENAMED from drawHighlight
   function drawResultHighlight(x, y, w, h, deviation) {
      let color = "transparent";
      const status = getStatus(deviation);
      if (status === "HIGH") color = "rgba(220, 53, 69, 0.7)";
      else if (status === "MEDIUM") color = "rgba(255, 193, 7, 0.7)";
      else if (status === "LOW") color = "rgba(40, 167, 69, 0.7)";

      if (color !== "transparent") {
         const ctx = overlayCanvas.getContext("2d");
         ctx.fillStyle = color;
         ctx.fillRect(x, y, w, h);
         ctx.fillStyle = "white";
         ctx.font = "bold 14px Arial";
         ctx.textAlign = "center";
         ctx.textBaseline = "middle";
         ctx.fillText(`${deviation.toFixed(0)}%`, x + w / 2, y + h / 2);
      }
   }

   // MODIFIED to accept baselineColor
   function renderResultsTable(results, baselineColor) {
      let tableHTML = `<p>Averaged Baseline Color: <span style="background-color:rgb(${baselineColor.r},${baselineColor.g},${baselineColor.b}); padding: 2px 8px; border-radius:4px; color:white;">RGB(${baselineColor.r},${baselineColor.g},${baselineColor.b})</span></p>
            <table><tr><th>Well</th><th>Deviation</th><th>Status</th></tr>`;
      results.sort((a, b) => b.deviation - a.deviation);
      results.forEach((res) => {
         const statusClass = getStatusClass(res.status);
         if (statusClass) {
            tableHTML += `<tr><td>${
               res.well
            }</td><td class="${statusClass}">${res.deviation.toFixed(
               1
            )}%</td><td class="${statusClass}">${res.status}</td></tr>`;
         }
      });
      tableHTML += "</table>";
      resultsSummary.innerHTML = tableHTML;
   }

   // --- History Functions (No changes) ---
   async function fetchHistory() {
      try {
         const res = await fetch(`${API_URL}/history`, {
            headers: { Authorization: `Bearer ${authToken}` },
         });
         if (!res.ok) throw new Error("Failed to fetch history");
         const data = await res.json();
         renderHistory(data);
      } catch (err) {
         console.error(err);
         historyList.innerHTML = "<p>Could not load analysis history.</p>";
      }
   }
   function renderHistory(items) {
      if (items.length === 0) {
         historyList.innerHTML = "<p>No saved analyses found.</p>";
         return;
      }
      let historyHTML = "";
      items.forEach((item) => {
         try {
            const summaryData = JSON.parse(item.summary);
            const deviationText = summaryData.topDeviations
               .map((d) => {
                  const statusClass = getStatusClass(d.status);
                  return `${
                     d.well
                  }: <span class="${statusClass}">${d.deviation.toFixed(0)}% ${
                     d.status
                  }</span>`;
               })
               .join(", ");
            historyHTML += `<div class="history-item"><img src="http://localhost:3001/${item.imagePath.replace(
               /\\/g,
               "/"
            )}" alt="Analysis thumbnail"><div><strong>Analyzed on:</strong> ${new Date(
               item.timestamp
            ).toLocaleString()}<br><strong>Top Deviations:</strong> ${deviationText}</div></div>`;
         } catch (e) {
            console.error(
               "Could not parse history item summary:",
               item.summary
            );
         }
      });
      historyList.innerHTML = historyHTML;
   }

   // --- Initial Load ---
   updateLoginState();
});
