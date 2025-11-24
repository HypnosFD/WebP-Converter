const app = document.getElementById("app");
const mainMenu = document.getElementById("mainMenu");
const singleCompare = document.getElementById("singleCompare");
const compareModeBtn = document.getElementById("compareModeBtn");
const batchConvertBtn = document.getElementById("batchConvertBtn");
const mainMenuBtn = document.getElementById("mainMenuBtn");
const statusDiv = document.getElementById("status");
const editorStatusDiv = document.getElementById("editorStatus");
const snackbar = document.getElementById("snackbar");

const uploadDropZone = document.getElementById("uploadDropZone");
const imageUpload = document.getElementById("imageUpload");
const uploadStatus = document.getElementById("uploadStatus");
const singleSliderWrapper = document.getElementById("singleSliderWrapper");
const singleSlider = document.getElementById("singleSlider");
const comparisonFileName = document.getElementById("comparisonFileName");
const downloadWebPBtn = document.getElementById("downloadWebPBtn");
const reconvertBtn = document.getElementById("reconvertBtn");

const qualityRange = document.getElementById("qualityRange");
const qualityValue = document.getElementById("qualityValue");
const effortRange = document.getElementById("effortRange");
const effortValue = document.getElementById("effortValue");
const losslessToggle = document.getElementById("losslessToggle");

let currentFile = null;
let currentFileName = null;
let currentWebPBlob = null;

let currentZoom = 1.0;
let panX = 0;
let panY = 0;

const SERVER_PORT = 6298;
const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const isFileProtocol = window.location.protocol === 'file:';
const isSamePort = window.location.port === String(SERVER_PORT);

const API_BASE = (isLocalhost && !isSamePort) || isFileProtocol
  ? `http://localhost:${SERVER_PORT}`
  : '';

console.log('🔌 API_BASE:', API_BASE);
console.log('🔌 SERVER_PORT:', SERVER_PORT);
console.log('🔌 Window Port:', window.location.port);

document.addEventListener("DOMContentLoaded", initApp);

compareModeBtn.addEventListener("click", showSingleCompare);
batchConvertBtn.addEventListener("click", handleBatchConvert);
mainMenuBtn.addEventListener("click", showMainMenu);
reconvertBtn.addEventListener("click", handleReConvert);
downloadWebPBtn.addEventListener("click", handleDownload);

uploadDropZone.addEventListener("click", () => imageUpload.click());
imageUpload.addEventListener("change", handleFileUpload);
uploadDropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadDropZone.classList.add("dragging");
});
uploadDropZone.addEventListener("dragleave", () =>
  uploadDropZone.classList.remove("dragging")
);
uploadDropZone.addEventListener("drop", handleFileDrop);

qualityRange.addEventListener("input", updateConfigDisplay);
effortRange.addEventListener("input", updateConfigDisplay);
losslessToggle.addEventListener("change", updateConfigDisplay);

[qualityRange, effortRange, losslessToggle].forEach((el) => {
  el.addEventListener("change", triggerReConvertDelay);
});
let reconvertTimeout = null;
function triggerReConvertDelay() {
  if (currentFileName) {
    reconvertBtn.disabled = true;
    editorStatusDiv.textContent = "Settings changed. Converting in 1 second...";
    clearTimeout(reconvertTimeout);
    reconvertTimeout = setTimeout(handleReConvert, 1000);
  }
}

function initApp() {
  showMainMenu();
  updateConfigDisplay();
  resetZoomPan();
}

function resetZoomPan() {
  currentZoom = 1.0;
  panX = 0;
  panY = 0;
}

function showMainMenu() {
  mainMenu.classList.remove("hidden");
  singleCompare.classList.add("hidden");
  statusDiv.textContent = "";
}

function showSingleCompare() {
  mainMenu.classList.add("hidden");
  singleCompare.classList.remove("hidden");
  editorStatusDiv.textContent =
    "Awaiting image selection (must be in single_input folder).";
}

function updateConfigDisplay() {
  effortValue.textContent = effortRange.value;

  if (losslessToggle.checked) {
    qualityRange.disabled = true;
    qualityValue.textContent = "N/A (Lossless)";
  } else {
    qualityRange.disabled = false;
    qualityValue.textContent = qualityRange.value;
  }
}

function showSnack(message, type = "success") {
  snackbar.textContent = message;
  snackbar.className = `show ${type}`;
  setTimeout(() => {
    snackbar.className = "";
  }, 3000);
}

function formatBytes(bytes, decimals = 2) {
  if (!+bytes) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

function handleBatchConvert() {
  statusDiv.textContent = "...Running Batch WebP conversion. Please wait.";
  statusDiv.style.color = "orange";
  batchConvertBtn.disabled = true;

  const config = getConversionConfig();
  const queryString = `?quality=${config.quality}&effort=${config.effort}&lossless=${config.lossless}`;

  fetch(`${API_BASE}/api/convert${queryString}`)
    .then((response) => response.json())
    .then((data) => {
      if (data.success) {
        showSnack("Batch conversion completed successfully!", "success");
        statusDiv.textContent =
          'Batch conversion completed. Check the "webp" folder.';
        statusDiv.style.color = "var(--color-success)";
      } else {
        statusDiv.textContent = `🛑 Error during batch conversion: ${data.message}`;
        statusDiv.style.color = "var(--color-error)";
        showSnack(`Batch conversion failed: ${data.message}`, "error");
      }
    })
    .catch((error) => {
      statusDiv.textContent = `🛑 Server communication error: ${error.message}`;
      statusDiv.style.color = "var(--color-error)";
      showSnack("Server connection failed.", "error");
      console.error("Fetch error:", error);
    })
    .finally(() => {
      batchConvertBtn.disabled = false;
    });
}

function getConversionConfig() {
  return {
    quality: parseInt(qualityRange.value),
    effort: parseInt(effortRange.value),
    lossless: losslessToggle.checked,
  };
}

function handleFileUpload() {
  const file = imageUpload.files[0];
  if (file) {
    triggerConversionByFile(file);
  }
}

function handleFileDrop(e) {
  e.preventDefault();
  uploadDropZone.classList.remove("dragging");
  const file = e.dataTransfer.files[0];
  if (file && (file.type === "image/jpeg" || file.type === "image/png")) {
    triggerConversionByFile(file);
  } else {
    uploadStatus.textContent =
      "🛑 Invalid file type. Please drop a JPG or PNG.";
    uploadStatus.style.color = "var(--color-error)";
  }
}

function handleReConvert() {
  if (currentFile) {
    clearTimeout(reconvertTimeout);
    editorStatusDiv.textContent = `Re-converting ${currentFile.name} with new settings...`;
    editorStatusDiv.style.color = "orange";
    reconvertBtn.disabled = true;
    downloadWebPBtn.disabled = true;
    triggerConversionByFile(currentFile);
  }
}

function triggerConversionByFile(file) {
  resetZoomPan();
  currentFile = file;
  currentFileName = file.name;

  uploadStatus.textContent = `Uploading & Converting: ${file.name}...`;
  uploadStatus.style.color = "orange";

  singleSliderWrapper.classList.remove("hidden");
  uploadDropZone.classList.add("hidden");
  reconvertBtn.disabled = true;
  downloadWebPBtn.disabled = true;

  const config = getConversionConfig();

  const formData = new FormData();
  formData.append('image', file);

  const queryString = `quality=${config.quality}&effort=${config.effort}&lossless=${config.lossless}`;

  fetch(`${API_BASE}/api/single-convert?${queryString}`, {
    method: 'POST',
    body: formData
  })
    .then((response) => {
      if (!response.ok) {
        return response.json().then((error) => {
          throw new Error(error.message);
        });
      }
      return response.json();
    })
    .then((data) => {
      if (!data.success) {
        throw new Error(data.message);
      }

      console.log('📊 Received from server:', data);
      console.log('📊 File sizes - Original:', data.originalSize, 'WebP:', data.webpSize);

      return fetch(data.webp).then(res => res.blob()).then(blob => {
        return {
          originalUrl: data.original,
          webpBlob: blob,
          webpUrl: data.webp,
          originalSize: data.originalSize,
          webpSize: data.webpSize
        };
      });
    })
    .then(({ originalUrl, webpBlob, webpUrl, originalSize, webpSize }) => {
      if (currentWebPBlob && currentWebPBlob.url) {
        URL.revokeObjectURL(currentWebPBlob.url);
      }
      currentWebPBlob = webpBlob;
      currentWebPBlob.url = URL.createObjectURL(webpBlob);

      const timestamp = new Date().getTime();
      renderSingleSlider(`${originalUrl}?t=${timestamp}`, `${webpUrl}?t=${timestamp}`, originalSize, webpSize);

      editorStatusDiv.textContent = `Conversion of ${currentFileName} successful.`;
      editorStatusDiv.style.color = "var(--color-success)";
      reconvertBtn.disabled = false;
      downloadWebPBtn.disabled = false;
      showSnack("Conversion completed successfully!");
    })
    .catch((error) => {
      console.error("Single conversion error:", error);
      editorStatusDiv.textContent = `🛑 Error: Failed to convert ${currentFileName}. ${error.message}`;
      editorStatusDiv.style.color = "var(--color-error)";
      reconvertBtn.disabled = false;
      downloadWebPBtn.disabled = true;
      showSnack("Conversion failed. Check console.", "error");
    });
}

function renderSingleSlider(originalUrl, webpUrl, originalSize = 0, webpSize = 0) {
  singleSliderWrapper.innerHTML = "";

  const sliderContainer = document.createElement("div");
  sliderContainer.className = "before-after-slider";

  const beforeImage = document.createElement("img");
  beforeImage.src = originalUrl;
  beforeImage.className = "before-img";
  beforeImage.alt = "Original Image";
  beforeImage.draggable = false;

  const afterImageDiv = document.createElement("div");
  afterImageDiv.className = "after-image";

  const afterImage = document.createElement("img");
  afterImage.src = webpUrl;
  afterImage.alt = "WebP Image";
  afterImage.draggable = false;

  const divider = document.createElement("div");
  divider.className = "divider";

  const updateContainerSize = () => {
    const naturalWidth = beforeImage.naturalWidth;
    const naturalHeight = beforeImage.naturalHeight;

    if (naturalWidth > 0 && naturalHeight > 0) {
      const aspectRatio = naturalHeight / naturalWidth;
      const currentWidth = sliderContainer.clientWidth;
      const newHeight = currentWidth * aspectRatio;

      sliderContainer.style.height = `${newHeight}px`;

      afterImage.style.width = `${currentWidth}px`;
    }
  };

  if (beforeImage.complete) {
    updateContainerSize();
  } else {
    beforeImage.onload = updateContainerSize;
  }

  window.addEventListener("resize", updateContainerSize);

  afterImageDiv.appendChild(afterImage);
  sliderContainer.appendChild(beforeImage);
  sliderContainer.appendChild(afterImageDiv);
  sliderContainer.appendChild(divider);

  const footer = document.createElement("div");
  footer.className = "slider-footer";

  const originalSizeStr = formatBytes(originalSize);
  const webpSizeStr = formatBytes(webpSize);
  const savings = originalSize > 0 ? Math.round((1 - webpSize / originalSize) * 100) : 0;
  const savingsSign = savings >= 0 ? '-' : '+';
  const savingsValue = Math.abs(savings);
  const savingsColor = savings >= 0 ? 'var(--color-success)' : 'var(--color-error)';

  footer.innerHTML = `
      <div class="comparison-labels">
          <span class="label-original">Original (${originalSizeStr})</span>
          <span class="label-webp">WebP (${webpSizeStr}) <span style="color:${savingsColor}; font-size:0.8em; margin-left:5px;">${savingsSign}${savingsValue}%</span></span>
      </div>
      <div class="hint" style="margin:0; font-size:0.8em;">
          Zoom: Scroll | Pan: Drag Image | Compare: Drag Handle
      </div>
  `;

  singleSliderWrapper.appendChild(sliderContainer);
  singleSliderWrapper.appendChild(footer);

  initSlider(sliderContainer, updateContainerSize);
}

function handleDownload() {
  if (!currentWebPBlob) {
    showSnack("No WebP image ready for download.", "error");
    return;
  }
  const link = document.createElement("a");
  link.href = currentWebPBlob.url;
  link.download = `${currentFileName.substring(0, currentFileName.lastIndexOf(".")) ||
    currentFileName
    }.webp`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showSnack(`${link.download} downloaded!`, "success");
}

function initSlider(slider, updateSizeFn) {
  const beforeImage = slider.querySelector(".before-img");
  const afterImage = slider.querySelector(".after-image");
  const afterImgTag = afterImage.querySelector("img");
  const divider = slider.querySelector(".divider");

  let isDraggingSlider = false;
  let isPanning = false;

  const imgLoader = new Image();
  imgLoader.onload = () => {
    if (updateSizeFn) updateSizeFn();
    applyTransform();
  };
  imgLoader.src = beforeImage.src;

  function handleZoom(e) {
    if (!slider.contains(e.target)) return;
    e.preventDefault();

    const delta = e.deltaY * -0.01;
    const zoomRate = 0.2;
    const newZoom = currentZoom + delta * zoomRate;

    currentZoom = Math.max(1.0, Math.min(newZoom, 5.0));

    const rect = slider.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const zoomFactor = currentZoom / (currentZoom - delta * zoomRate);
    panX = mouseX - (mouseX - panX) * zoomFactor;
    panY = mouseY - (mouseY - panY) * zoomFactor;

    const maxPanX = (slider.offsetWidth * currentZoom - slider.offsetWidth) / 2;
    const maxPanY = (slider.offsetHeight * currentZoom - slider.offsetHeight) / 2;

    panX = Math.max(-maxPanX, Math.min(panX, maxPanX));
    panY = Math.max(-maxPanY, Math.min(panY, maxPanY));

    applyTransform();
  }

  slider.addEventListener("wheel", handleZoom, { passive: false });

  function onMouseDown(e) {
    if (e.target.closest('.divider')) {
      isDraggingSlider = true;
      slider.classList.add("dragging");
      e.preventDefault();
    } else if (slider.contains(e.target)) {
      isPanning = true;
      slider.startX = e.clientX || e.touches[0].clientX;
      slider.startY = e.clientY || e.touches[0].clientY;
      slider.startPanX = panX;
      slider.startPanY = panY;
      slider.style.cursor = 'grabbing';
    }
  }

  function onMouseUp() {
    isDraggingSlider = false;
    isPanning = false;
    slider.classList.remove("dragging");
    slider.style.cursor = 'ew-resize';
  }

  function onMouseMove(e) {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const rect = slider.getBoundingClientRect();

    if (isDraggingSlider) {
      let x = clientX - rect.left;
      if (x < 0) x = 0;
      if (x > rect.width) x = rect.width;

      const leftPercentage = (x / rect.width) * 100;

      afterImage.style.width = `${100 - leftPercentage}%`;
      divider.style.left = `${leftPercentage}%`;

      applyTransform();
    } else if (isPanning) {
      const dx = clientX - slider.startX;
      const dy = clientY - slider.startY;

      panX = slider.startPanX + dx;
      panY = slider.startPanY + dy;

      const maxPanX = (slider.offsetWidth * currentZoom - slider.offsetWidth) / 2;
      const maxPanY = (slider.offsetHeight * currentZoom - slider.offsetHeight) / 2;

      panX = Math.max(-maxPanX, Math.min(panX, maxPanX));
      panY = Math.max(-maxPanY, Math.min(panY, maxPanY));

      applyTransform();
    }
  }

  slider.removeEventListener("mousedown", onMouseDown);
  document.removeEventListener("mouseup", onMouseUp);
  document.removeEventListener("mousemove", onMouseMove);

  slider.addEventListener("mousedown", onMouseDown);
  document.addEventListener("mouseup", onMouseUp);
  document.addEventListener("mousemove", onMouseMove);

  slider.addEventListener("touchstart", (e) => {
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent("mousedown", {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    onMouseDown(mouseEvent);
  }, { passive: false });

  document.addEventListener("touchend", onMouseUp);
  document.addEventListener("touchmove", onMouseMove, { passive: false });

  function applyTransform() {
    const transformValue = `translate(${panX}px, ${panY}px) scale(${currentZoom})`;

    beforeImage.style.transform = transformValue;
    afterImgTag.style.transform = transformValue;

    beforeImage.style.transformOrigin = 'center center';
    afterImgTag.style.transformOrigin = 'center center';
  }
}
