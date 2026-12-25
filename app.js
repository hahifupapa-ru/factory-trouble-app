const DB_NAME = "FactoryTroubleDB";
const STORE_NAME = "troubles";

let editingId = null;
let editingPhotoBlob = null;
let editingCreatedAt = null;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      e.target.result.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveRecord(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).add(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function updateRecord(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteRecord(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function startEdit(item) {
  editingId = item.id;
  editingPhotoBlob = item.photoBlob || null;
  editingCreatedAt = item.createdAt || new Date().toISOString();

  document.getElementById("machine").value = item.machine || "";
  document.getElementById("part").value = item.part || "";
  document.getElementById("size").value = item.size || "";
  document.getElementById("price").value = item.price || "";
  document.getElementById("solution").value = item.solution || "";
  document.getElementById("photo").value = "";

  document.getElementById("submitBtn").textContent = "更新する";
  document.getElementById("cancelEditBtn").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function resetEditMode() {
  editingId = null;
  editingPhotoBlob = null;
  editingCreatedAt = null;
  const photoStatus = document.getElementById("photoStatus");
  if (photoStatus) photoStatus.textContent = "写真：未選択";

  document.getElementById("troubleForm").reset();
  document.getElementById("submitBtn").textContent = "登録する";
  document.getElementById("cancelEditBtn").hidden = true;
}

function toLocalDateKey(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function loadRecords(keyword = document.getElementById("search").value) {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, "readonly");
  const req = tx.objectStore(STORE_NAME).getAll();
  req.onsuccess = () => {
    const q = keyword.trim().toLowerCase();
    const dateFrom = document.getElementById("dateFrom").value;
    const dateTo = document.getElementById("dateTo").value;
    const sortOrder = document.getElementById("sortOrder").value;

    const items = req.result
      .filter((item) => {
        const text = `${item.machine} ${item.part} ${item.size} ${item.solution}`.toLowerCase();
        if (q && !text.includes(q)) return false;

        const itemDate = toLocalDateKey(item.createdAt);
        if (dateFrom && (!itemDate || itemDate < dateFrom)) return false;
        if (dateTo && (!itemDate || itemDate > dateTo)) return false;
        return true;
      })
      .sort((a, b) => {
        const timeA = Date.parse(a.createdAt || "") || 0;
        const timeB = Date.parse(b.createdAt || "") || 0;
        return sortOrder === "asc" ? timeA - timeB : timeB - timeA;
      });

    renderList(items);
  };
}


function formatDateTime(isoString) {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}/${m}/${d} ${hh}:${mm}`;
}

function renderList(items) {
  const list = document.getElementById("list");
  list.innerHTML = "";
  for (const item of items) {
    const createdText = formatDateTime(item.createdAt);
    const updatedText = item.updatedAt ? `（更新: ${formatDateTime(item.updatedAt)}）` : "";

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <div class="card-date">登録: ${createdText}${updatedText}</div>
      <div><strong>${escapeHtml(item.machine)}</strong> / ${escapeHtml(item.part)}</div>
      <div>サイズ: ${escapeHtml(item.size || "-")}　値段: ${item.price ? item.price + "円" : "-"}</div>
      <div>解決方法: ${escapeHtml(item.solution)}</div>
    `;
        if (item.photoBlob) {
      const photoUrl = URL.createObjectURL(item.photoBlob);
      const img = document.createElement("img");
      img.src = photoUrl;
      img.alt = `${item.machine} ${item.part} の写真`;
      img.addEventListener("click", () => openPhotoModal(photoUrl, img.alt));
      card.appendChild(img);
    }

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.textContent = "編集";
    editBtn.addEventListener("click", () => startEdit(item));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn-danger";
    deleteBtn.textContent = "削除";
    deleteBtn.addEventListener("click", async () => {
      if (!confirm(`「${item.machine} / ${item.part}」を削除しますか？`)) return;
      await deleteRecord(item.id);
      if (editingId === item.id) resetEditMode();
      loadRecords(document.getElementById("search").value);
    });

    actions.append(editBtn, deleteBtn);
    card.appendChild(actions);
    list.appendChild(card);
  }
}


function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (s) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[s]));
}

async function resizeImage(file, maxSize = 1280, quality = 0.8) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    return blob || file;
  } catch {
    return file;
  }
}

document.getElementById("troubleForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const photoFile = document.getElementById("photo").files[0] || null;
  const newPhotoBlob = photoFile ? await resizeImage(photoFile) : null;

  const baseData = {
    machine: document.getElementById("machine").value,
    part: document.getElementById("part").value,
    size: document.getElementById("size").value,
    price: document.getElementById("price").value,
    solution: document.getElementById("solution").value
  };

  if (editingId !== null) {
    await updateRecord({
      ...baseData,
      id: editingId,
      photoBlob: newPhotoBlob || editingPhotoBlob,
      createdAt: editingCreatedAt,
      updatedAt: new Date().toISOString()
    });
  } else {
    await saveRecord({
      ...baseData,
      photoBlob: newPhotoBlob,
      createdAt: new Date().toISOString()
    });
  }

  resetEditMode();
  loadRecords(document.getElementById("search").value);
});

document.getElementById("cancelEditBtn").addEventListener("click", resetEditMode);

document.getElementById("search").addEventListener("input", (e) => {
  loadRecords(e.target.value);
});
document.getElementById("dateFrom").addEventListener("change", () => loadRecords());
document.getElementById("dateTo").addEventListener("change", () => loadRecords());
document.getElementById("sortOrder").addEventListener("change", () => loadRecords());

document.getElementById("clearFilterBtn").addEventListener("click", () => {
  document.getElementById("search").value = "";
  document.getElementById("dateFrom").value = "";
  document.getElementById("dateTo").value = "";
  document.getElementById("sortOrder").value = "desc";
  loadRecords();
});

loadRecords();
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

function makeRecordKey(item) {
  return `${item.createdAt || ""}|${item.machine || ""}|${item.part || ""}`;
}

async function getAllRecords() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function exportBackup() {
  const records = await getAllRecords();
  const serialized = [];

  for (const item of records) {
    const photoDataUrl = item.photoBlob ? await blobToDataUrl(item.photoBlob) : null;
    serialized.push({
      machine: item.machine || "",
      part: item.part || "",
      size: item.size || "",
      price: item.price || "",
      solution: item.solution || "",
      createdAt: item.createdAt || "",
      updatedAt: item.updatedAt || null,
      photoDataUrl
    });
  }

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    records: serialized
  };

  const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `factory-troubles-${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function importBackup(file, mode) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  const rawRecords = Array.isArray(parsed.records) ? parsed.records : [];

  if (mode === "replace") {
    const ok = confirm(
      `現在の履歴をすべて削除し、${rawRecords.length}件のデータで丸ごと復元しますか？`
    );
    if (!ok) return;
  }

  const prepared = [];
  for (const item of rawRecords) {
    const photoBlob = item.photoDataUrl ? await dataUrlToBlob(item.photoDataUrl) : null;
    prepared.push({
      machine: item.machine || "",
      part: item.part || "",
      size: item.size || "",
      price: item.price || "",
      solution: item.solution || "",
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || null,
      photoBlob
    });
  }

  const existingKeys = new Set(
    mode === "append" ? (await getAllRecords()).map(makeRecordKey) : []
  );

  const db = await openDB();
  let addedCount = 0;
  let skippedCount = 0;

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    if (mode === "replace") store.clear();

    for (const rec of prepared) {
      const key = makeRecordKey(rec);
      if (mode === "append" && existingKeys.has(key)) {
        skippedCount++;
        continue;
      }
      existingKeys.add(key);
      store.add(rec);
      addedCount++;
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  resetEditMode();
  loadRecords(document.getElementById("search").value);
  alert(
    mode === "replace"
      ? `丸ごと復元が完了しました（${addedCount}件）。`
      : `追加読み込みが完了しました（追加: ${addedCount}件 / 重複スキップ: ${skippedCount}件）。`
  );
}

document.getElementById("exportBtn").addEventListener("click", async () => {
  try {
    await exportBackup();
  } catch {
    alert("書き出しに失敗しました。");
  }
});

document.getElementById("importAppendBtn").addEventListener("click", () => {
  document.getElementById("importAppendInput").click();
});

document.getElementById("importReplaceBtn").addEventListener("click", () => {
  document.getElementById("importReplaceInput").click();
});

document.getElementById("importAppendInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    await importBackup(file, "append");
  } catch {
    alert("JSONファイルの形式を確認してください。");
  }
});

document.getElementById("importReplaceInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    await importBackup(file, "replace");
  } catch {
    alert("JSONファイルの形式を確認してください。");
  }
});
const photoModal = document.getElementById("photoModal");
const photoModalImg = document.getElementById("photoModalImg");

function openPhotoModal(src, altText) {
  photoModalImg.src = src;
  photoModalImg.alt = altText || "拡大写真";
  photoModal.hidden = false;
}

function closePhotoModal() {
  photoModal.hidden = true;
  photoModalImg.src = "";
}

document.getElementById("closePhotoModalBtn").addEventListener("click", closePhotoModal);

photoModal.addEventListener("click", (e) => {
  if (e.target === photoModal || e.target === photoModalImg) {
    closePhotoModal();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !photoModal.hidden) {
    closePhotoModal();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
document.getElementById("photo").addEventListener("change", (e) => {
  const status = document.getElementById("photoStatus");
  if (!status) return;
  status.textContent = e.target.files[0] ? `写真：${e.target.files[0].name}` : "写真：未選択";
});
