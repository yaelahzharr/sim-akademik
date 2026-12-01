/* SimAkademik — logika portal: login, navigasi, modul akademik. */
(function () {
  "use strict";

  var SESSION_KEY = "simakademik_user";
  var PASS_MARK = 75;
  var EXAM_MINUTES = 60;
  var EXAM_COUNT = 40;

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Util ---------- */
  function sha256Hex(text) {
    var data = new TextEncoder().encode(text);
    return crypto.subtle.digest("SHA-256", data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function currentUser() { return sessionStorage.getItem(SESSION_KEY); }

  /* ---------- Navigasi ---------- */
  var VIEWS = ["dashboard", "sim-rak", "sim-net", "akademik", "praktik", "praktik-run", "ujian-transisi", "sesi", "hasil"];
  var frameLoaded = {};

  function showView(name) {
    if (!currentUser()) { showLogin(); return; }
    if (VIEWS.indexOf(name) === -1) name = "dashboard";
    if (name === "praktik-run" && !prak) name = "praktik";
    if (name === "ujian-transisi" && !ujianState) name = "akademik";
    $("view-login").hidden = true;
    $("app").hidden = false;
    VIEWS.forEach(function (v) { $("view-" + v).hidden = v !== name; });
    var navName = name === "praktik-run" ? "praktik" : name;
    document.querySelectorAll(".nav-item").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-nav") === navName);
    });
    if (name === "sim-rak" && !frameLoaded.rak) {
      $("frame-rak").src = "https://rak.digitalinwith.ai.id";
      frameLoaded.rak = true;
    }
    if (name === "sim-net" && !frameLoaded.net) {
      $("frame-net").src = "https://netsim.digitalinwith.ai.id";
      frameLoaded.net = true;
    }
    if (name === "praktik") {
      loadPraktik().then(renderPraktikList);
    }
    window.scrollTo(0, 0);
  }

  function showLogin() {
    $("app").hidden = true;
    $("view-login").hidden = false;
  }

  /* ---------- Login ---------- */
  $("login-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var user = $("login-user").value.trim();
    var pass = $("login-pass").value;
    var err = $("login-error");
    var btn = $("login-btn");
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = "Memeriksa…";
    sha256Hex(pass).then(function (hash) {
      var found = (window.AUTH_USERS || []).some(function (u) {
        return u.username === user && u.sha256 === hash;
      });
      btn.disabled = false;
      btn.textContent = "Masuk";
      if (found) {
        sessionStorage.setItem(SESSION_KEY, user);
        $("login-pass").value = "";
        enterApp();
      } else {
        err.textContent = "Nama pengguna atau kata sandi salah. Periksa lagi ejaannya, lalu coba kembali.";
        err.hidden = false;
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = "Masuk";
      err.textContent = "Peramban tidak dapat memproses login di konteks ini. Buka portal melalui alamat http/https, bukan berkas lokal.";
      err.hidden = false;
    });
  });

  $("btn-logout").addEventListener("click", function () {
    stopTimer();
    stopPrakTimer();
    prak = null;
    ujianState = null;
    sesi = null;
    sessionStorage.removeItem(SESSION_KEY);
    showLogin();
  });

  function enterApp() {
    var u = currentUser();
    $("user-name").textContent = u;
    $("user-avatar").textContent = u.charAt(0);
    showView("dashboard");
    loadBank();
  }

  document.querySelectorAll("[data-nav]").forEach(function (b) {
    b.addEventListener("click", function () { showView(b.getAttribute("data-nav")); });
  });
  document.querySelectorAll("[data-open]").forEach(function (b) {
    b.addEventListener("click", function () { showView(b.getAttribute("data-open")); });
  });

  /* ---------- Bank soal ---------- */
  var bankPromise = null;
  var bankCache = null;
  function loadBank() {
    if (!bankPromise) {
      bankPromise = fetch("soal.json")
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (data) {
          bankCache = data;
          $("bank-info").textContent =
            "Bank soal saat ini berisi " + data.length + " soal. " +
            (data.length < EXAM_COUNT
              ? "Karena jumlahnya kurang dari " + EXAM_COUNT + ", mode ujian memakai seluruh soal yang tersedia."
              : "Mode ujian mengambil " + EXAM_COUNT + " soal secara acak dari bank soal.");
          return data;
        })
        .catch(function () {
          $("bank-info").textContent = "Bank soal gagal dimuat. Pastikan berkas soal.json berada satu folder dengan halaman ini, lalu muat ulang.";
          return [];
        });
    }
    return bankPromise;
  }

  /* ---------- Bank tugas praktik ---------- */
  var praktikPromise = null;
  var praktikCache = null;
  function loadPraktik() {
    if (!praktikPromise) {
      praktikPromise = fetch("praktik.json")
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (data) {
          praktikCache = data;
          $("praktik-info").textContent =
            "Bank tugas saat ini berisi " + data.length + " tugas praktik. " +
            "Pilih tugas untuk berlatih bebas, atau hadapi tugas acak sebagai komponen praktik pada mode ujian.";
          return data;
        })
        .catch(function () {
          $("praktik-info").textContent = "Bank tugas praktik gagal dimuat. Pastikan berkas praktik.json berada satu folder dengan halaman ini, lalu muat ulang.";
          return [];
        });
    }
    return praktikPromise;
  }

  function simLabel(sim) { return sim === "rak" ? "Simulator Rak Server" : "Simulator Jaringan"; }
  function simUrl(sim) {
    return sim === "rak" ? "https://rak.digitalinwith.ai.id" : "https://netsim.digitalinwith.ai.id";
  }

  function renderPraktikList() {
    var wrap = $("praktik-list");
    if (!wrap || !praktikCache) return;
    wrap.innerHTML = "";
    praktikCache.forEach(function (task) {
      var card = document.createElement("article");
      card.className = "card";
      var tag = document.createElement("p");
      tag.className = "card-tag";
      tag.textContent = "Praktik · " + simLabel(task.simulator);
      var h = document.createElement("h3");
      h.textContent = task.judul;
      var meta = document.createElement("p");
      meta.className = "prak-task-meta";
      meta.textContent = "Tingkat " + task.tingkat + " · target " + task.waktu_menit + " menit · " +
        task.checklist.length + " langkah";
      var desc = document.createElement("p");
      desc.textContent = task.tujuan;
      var btn = document.createElement("button");
      btn.className = "btn btn-primary";
      btn.textContent = "Mulai praktik";
      btn.addEventListener("click", function () { openPraktikRun("latihan", task, null); });
      card.appendChild(tag); card.appendChild(h); card.appendChild(meta);
      card.appendChild(desc); card.appendChild(btn);
      wrap.appendChild(card);
    });
  }

  /* ---------- Ruang kerja praktik ---------- */
  var prak = null; // {mode:"latihan"|"ujian", task, checked{}, onDone, elapsed}
  var prakInt = null;

  function openPraktikRun(mode, task, onDone) {
    stopPrakTimer();
    prak = { mode: mode, task: task, checked: {}, onDone: onDone || null, elapsed: 0 };
    $("prak-sim-label").textContent = (mode === "ujian" ? "Ujian Praktik · " : "Praktik · ") + simLabel(task.simulator);
    $("prak-judul").textContent = task.judul;
    $("prak-tingkat").textContent = "Tingkat " + task.tingkat + " · target " + task.waktu_menit + " menit";
    $("prak-skenario").textContent = task.skenario;
    $("prak-tujuan").textContent = task.tujuan;
    $("prak-kriteria").textContent = task.kriteria;
    $("prak-ujian-box").hidden = mode !== "ujian";
    $("prak-honest").checked = false;
    $("btn-prak-batal").hidden = mode === "ujian";
    $("btn-prak-selesai").disabled = mode === "ujian";
    $("btn-prak-selesai").textContent = mode === "ujian" ? "Selesai praktik" : "Selesai & kembali";
    $("prak-panel").classList.remove("collapsed");
    $("btn-prak-expand").hidden = true;
    var frame = $("frame-praktik");
    if (frame.getAttribute("data-sim") !== task.simulator) {
      frame.src = simUrl(task.simulator);
      frame.setAttribute("data-sim", task.simulator);
    }
    renderChecklist();
    startPrakTimer();
    showView("praktik-run");
  }

  function prakDoneCount() {
    return prak.task.checklist.filter(function (_, i) { return prak.checked[i]; }).length;
  }
  function prakScore() {
    var total = prak.task.checklist.length;
    return total ? Math.round((prakDoneCount() / total) * 100) : 0;
  }

  function renderChecklist() {
    var box = $("prak-checklist");
    box.innerHTML = "";
    prak.task.checklist.forEach(function (teks, i) {
      var label = document.createElement("label");
      label.className = "check-item" + (prak.checked[i] ? " done" : "");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !!prak.checked[i];
      cb.addEventListener("change", function () {
        prak.checked[i] = cb.checked;
        renderChecklist();
      });
      label.appendChild(cb);
      label.appendChild(document.createTextNode(teks));
      box.appendChild(label);
    });
    var total = prak.task.checklist.length;
    var pct = prakScore();
    $("prak-progress-bar").style.width = pct + "%";
    $("prak-progress-text").textContent = prakDoneCount() + " dari " + total + " langkah (" + pct + "%)";
  }

  /* Penghitung waktu praktik: naik terus, sekadar informasi (tidak auto-submit). */
  function startPrakTimer() {
    stopPrakTimer();
    renderPrakTimer();
    prakInt = setInterval(function () {
      if (!prak) { stopPrakTimer(); return; }
      prak.elapsed++;
      renderPrakTimer();
    }, 1000);
  }
  function renderPrakTimer() {
    if (!prak) return;
    var m = Math.floor(prak.elapsed / 60);
    var s = prak.elapsed % 60;
    var el = $("prak-timer");
    el.textContent = ("0" + m).slice(-2) + ":" + ("0" + s).slice(-2);
    el.classList.toggle("over", prak.elapsed > prak.task.waktu_menit * 60);
  }
  function stopPrakTimer() { if (prakInt) { clearInterval(prakInt); prakInt = null; } }

  $("prak-honest").addEventListener("change", function () {
    if (prak && prak.mode === "ujian") $("btn-prak-selesai").disabled = !$("prak-honest").checked;
  });

  $("btn-prak-selesai").addEventListener("click", function () {
    if (!prak) return;
    var score = prakScore();
    var mode = prak.mode;
    var cb = prak.onDone;
    stopPrakTimer();
    prak = null;
    if (mode === "ujian" && cb) cb(score);
    else showView("praktik");
  });

  $("btn-prak-batal").addEventListener("click", function () {
    stopPrakTimer();
    prak = null;
    showView("praktik");
  });

  $("btn-prak-collapse").addEventListener("click", function () {
    $("prak-panel").classList.add("collapsed");
    $("btn-prak-expand").hidden = false;
  });
  $("btn-prak-expand").addEventListener("click", function () {
    $("prak-panel").classList.remove("collapsed");
    $("btn-prak-expand").hidden = true;
  });

  /* ---------- Sesi soal (latihan & ujian) ---------- */
  var sesi = null; // {mode, list, idx, answers{}, ragu:Set, locked{}}

  function startSesi(mode, list) {
    sesi = {
      mode: mode,
      list: list,
      idx: 0,
      answers: {},
      locked: {},
      ragu: {}
    };
    $("sesi-title").textContent = mode === "ujian" ? "Ujian" : "Latihan";
    $("nomor-box").hidden = mode !== "ujian";
    $("btn-ragu").hidden = mode !== "ujian";
    $("btn-submit").hidden = mode !== "ujian";
    $("sesi-timer").hidden = mode !== "ujian";
    if (mode === "ujian") startTimer();
    showView("sesi");
    renderSoal();
    renderNomor();
  }

  function renderSoal() {
    var q = sesi.list[sesi.idx];
    var total = sesi.list.length;
    $("sesi-progress").textContent = "Soal " + (sesi.idx + 1) + " dari " + total;
    $("soal-kategori").textContent = q.kategori || "";
    $("soal-teks").textContent = q.soal;

    var box = $("soal-pilihan");
    box.innerHTML = "";
    var locked = !!sesi.locked[sesi.idx];
    q.pilihan.forEach(function (teks, i) {
      var label = document.createElement("label");
      var radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "pilihan";
      radio.disabled = locked;
      if (sesi.answers[sesi.idx] === i) {
        radio.checked = true;
        label.classList.add("picked");
      }
      if (locked) {
        if (i === q.jawaban) label.classList.add("correct");
        else if (sesi.answers[sesi.idx] === i) label.classList.add("wrong");
      }
      radio.addEventListener("change", function () { pilihJawaban(i); });
      label.appendChild(radio);
      label.appendChild(document.createTextNode(teks));
      box.appendChild(label);
    });

    renderFeedback();
    $("btn-prev").disabled = sesi.idx === 0;
    $("btn-next").disabled = sesi.idx === total - 1;
    $("btn-ragu").textContent = sesi.ragu[sesi.idx] ? "Hapus tanda ragu-ragu" : "Tandai ragu-ragu";
    $("btn-ragu").classList.toggle("btn-accent", !!sesi.ragu[sesi.idx]);
  }

  function renderFeedback() {
    var fb = $("soal-feedback");
    if (sesi.mode !== "latihan" || !sesi.locked[sesi.idx]) { fb.hidden = true; return; }
    var q = sesi.list[sesi.idx];
    var benar = sesi.answers[sesi.idx] === q.jawaban;
    fb.className = "feedback " + (benar ? "ok" : "bad");
    fb.innerHTML = "";
    var h = document.createElement("h5");
    h.textContent = benar ? "Benar." : "Belum tepat. Jawaban yang benar: " + q.pilihan[q.jawaban];
    var p = document.createElement("p");
    p.textContent = q.pembahasan || "";
    fb.appendChild(h);
    fb.appendChild(p);
    fb.hidden = false;
  }

  function pilihJawaban(i) {
    if (sesi.locked[sesi.idx]) return;
    sesi.answers[sesi.idx] = i;
    if (sesi.mode === "latihan") {
      sesi.locked[sesi.idx] = true; // kunci & tampilkan pembahasan
    }
    renderSoal();
    renderNomor();
  }

  function renderNomor() {
    if (!sesi || sesi.mode !== "ujian") return;
    var grid = $("nomor-grid");
    grid.innerHTML = "";
    sesi.list.forEach(function (_, i) {
      var b = document.createElement("button");
      b.textContent = i + 1;
      if (sesi.answers[i] !== undefined) b.classList.add("answered");
      if (sesi.ragu[i]) b.classList.add("ragu");
      if (i === sesi.idx) b.classList.add("current");
      b.addEventListener("click", function () { sesi.idx = i; renderSoal(); renderNomor(); });
      grid.appendChild(b);
    });
  }

  $("btn-prev").addEventListener("click", function () {
    if (sesi.idx > 0) { sesi.idx--; renderSoal(); renderNomor(); }
  });
  $("btn-next").addEventListener("click", function () {
    if (sesi.idx < sesi.list.length - 1) { sesi.idx++; renderSoal(); renderNomor(); }
  });
  $("btn-ragu").addEventListener("click", function () {
    sesi.ragu[sesi.idx] = !sesi.ragu[sesi.idx];
    renderSoal();
    renderNomor();
  });

  /* ---------- Timer ujian ---------- */
  var timerInt = null;
  var sisaDetik = 0;
  function startTimer() {
    stopTimer();
    sisaDetik = EXAM_MINUTES * 60;
    renderTimer();
    timerInt = setInterval(function () {
      sisaDetik--;
      renderTimer();
      if (sisaDetik <= 0) { stopTimer(); submitUjian(true); }
    }, 1000);
  }
  function renderTimer() {
    var m = Math.floor(sisaDetik / 60);
    var s = sisaDetik % 60;
    var el = $("sesi-timer");
    el.textContent = ("0" + m).slice(-2) + ":" + ("0" + s).slice(-2);
    el.classList.toggle("timer-low", sisaDetik <= 300);
  }
  function stopTimer() { if (timerInt) { clearInterval(timerInt); timerInt = null; } }

  /* ---------- Mulai mode ---------- */
  $("btn-start-latihan").addEventListener("click", function () {
    loadBank().then(function (bank) {
      if (!bank.length) return;
      stopTimer();
      startSesi("latihan", bank.slice());
    });
  });
  $("btn-start-ujian").addEventListener("click", function () {
    loadBank().then(function (bank) {
      if (!bank.length) return;
      var list = shuffle(bank).slice(0, Math.min(EXAM_COUNT, bank.length));
      startSesi("ujian", list);
    });
  });

  /* ---------- Submit ujian & hasil ---------- */
  $("btn-submit").addEventListener("click", function () {
    var belum = sesi.list.filter(function (_, i) { return sesi.answers[i] === undefined; }).length;
    if (belum > 0) {
      if (!window.confirm("Masih ada " + belum + " soal belum dijawab. Serahkan ujian sekarang?")) return;
    } else if (!window.confirm("Serahkan ujian sekarang? Jawaban tidak dapat diubah setelah diserahkan.")) return;
    submitUjian(false);
  });

  /* ---------- Ujian dua komponen: teori lalu praktik ---------- */
  var ujianState = null;
  // {list, answers, benar, total, nilaiTeori, otomatis, prakTasks[], prakIdx, prakScores[]}

  function submitUjian(otomatis) {
    stopTimer();
    var benar = 0;
    sesi.list.forEach(function (q, i) { if (sesi.answers[i] === q.jawaban) benar++; });
    var total = sesi.list.length;
    ujianState = {
      list: sesi.list,
      answers: sesi.answers,
      benar: benar,
      total: total,
      nilaiTeori: Math.round((benar / total) * 100),
      otomatis: otomatis,
      prakTasks: null,
      prakIdx: 0,
      prakScores: []
    };
    sesi = null;
    $("transisi-nilai-teori").textContent = ujianState.nilaiTeori;
    $("transisi-detail").textContent =
      benar + " dari " + total + " soal benar" +
      (otomatis ? " · komponen teori diserahkan otomatis karena waktu habis" : "") +
      ". Nilai ini berbobot 60% dari nilai akhir.";
    showView("ujian-transisi");
  }

  $("btn-lanjut-praktik").addEventListener("click", function () {
    if (!ujianState) return;
    var btn = $("btn-lanjut-praktik");
    btn.disabled = true;
    btn.textContent = "Menyiapkan tugas…";
    loadPraktik().then(function (bank) {
      btn.disabled = false;
      btn.textContent = "Mulai bagian praktik";
      var rak = shuffle(bank.filter(function (t) { return t.simulator === "rak"; }));
      var jar = shuffle(bank.filter(function (t) { return t.simulator === "jaringan"; }));
      if (!rak.length || !jar.length) {
        // Bank praktik tidak lengkap: nilai akhir dari teori saja, dinyatakan apa adanya.
        finalizeUjian(null);
        return;
      }
      ujianState.prakTasks = [rak[0], jar[0]];
      ujianState.prakIdx = 0;
      ujianState.prakScores = [];
      startUjianPraktikBerikut();
    });
  });

  function startUjianPraktikBerikut() {
    var task = ujianState.prakTasks[ujianState.prakIdx];
    openPraktikRun("ujian", task, function (score) {
      ujianState.prakScores.push(score);
      ujianState.prakIdx++;
      if (ujianState.prakIdx < ujianState.prakTasks.length) {
        startUjianPraktikBerikut();
      } else {
        var totalSkor = ujianState.prakScores.reduce(function (a, b) { return a + b; }, 0);
        finalizeUjian(Math.round(totalSkor / ujianState.prakScores.length));
      }
    });
  }

  function finalizeUjian(nilaiPraktik) {
    var st = ujianState;
    var adaPraktik = nilaiPraktik !== null;
    var nilaiAkhir = adaPraktik
      ? Math.round(0.6 * st.nilaiTeori + 0.4 * nilaiPraktik)
      : st.nilaiTeori;
    var lulus = nilaiAkhir >= PASS_MARK;

    $("hasil-nilai").textContent = nilaiAkhir;
    var status = $("hasil-status");
    status.textContent = lulus ? "Lulus" : "Belum lulus";
    status.className = "score-status " + (lulus ? "pass" : "fail");
    $("hasil-detail").textContent =
      "Teori: " + st.benar + " dari " + st.total + " soal benar (nilai " + st.nilaiTeori + ")" +
      (adaPraktik
        ? " · Praktik: " + st.prakScores.map(function (s, i) {
            return st.prakTasks[i].judul + " = " + s;
          }).join("; ")
        : " · Komponen praktik tidak tersedia pada bank tugas, nilai akhir dihitung dari teori saja") +
      " · ambang kelulusan " + PASS_MARK +
      (st.otomatis ? " · teori diserahkan otomatis karena waktu habis" : "");
    $("hasil-ringkasan").textContent = lulus
      ? "Nilai akhir kamu memenuhi ambang kelulusan. Periksa kembali pembahasan teori di bawah untuk soal yang masih keliru."
      : "Nilai akhir kamu belum mencapai " + PASS_MARK + ". Pelajari pembahasan teori di bawah, lalu berlatih lagi lewat mode latihan dan latihan praktik.";

    $("hasil-breakdown").hidden = false;
    $("bd-teori").textContent = st.nilaiTeori;
    $("bd-praktik").textContent = adaPraktik ? nilaiPraktik : "—";
    $("bd-akhir").textContent = nilaiAkhir;

    var wrap = $("hasil-review");
    wrap.innerHTML = "";
    st.list.forEach(function (q, i) {
      var userAns = st.answers[i];
      var ok = userAns === q.jawaban;
      var item = document.createElement("article");
      item.className = "review-item " + (ok ? "ok" : "bad");
      var h = document.createElement("h4");
      h.textContent = (i + 1) + ". " + q.soal;
      var badge = document.createElement("span");
      badge.className = "review-badge " + (ok ? "ok" : "bad");
      badge.textContent = ok ? "Benar" : "Salah";
      h.appendChild(badge);
      var pa = document.createElement("p");
      pa.className = "rv-answer";
      pa.textContent = "Jawaban kamu: " + (userAns === undefined ? "(tidak dijawab)" : q.pilihan[userAns]) +
        " · Kunci: " + q.pilihan[q.jawaban];
      var pe = document.createElement("p");
      pe.className = "rv-explain";
      pe.textContent = q.pembahasan || "";
      item.appendChild(h); item.appendChild(pa); item.appendChild(pe);
      wrap.appendChild(item);
    });

    showView("hasil");
  }

  /* ---------- Boot ---------- */
  if (currentUser()) enterApp(); else showLogin();
})();
