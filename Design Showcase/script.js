const SCREENS = [
  { src: "assets/1-home.jpg", title: "Home" },
  { src: "assets/2-about.jpg", title: "About" },
  { src: "assets/3-services.jpg", title: "Services" },
  { src: "assets/4-projects.jpg", title: "Projects" },
  { src: "assets/5-project-detail.jpg", title: "Project Detail" },
  { src: "assets/6-contact.jpg", title: "Contact" },
  { src: "assets/7-menu.jpg", title: "Menu" },
];

const grid = document.getElementById("screens-grid");

SCREENS.forEach((screen, index) => {
  const card = document.createElement("div");
  card.className = "screen-card";
  card.innerHTML = `
    <div class="screen-thumb" data-index="${index}">
      <img src="${screen.src}" alt="${screen.title}" loading="lazy">
    </div>
    <div class="screen-label">
      <span class="screen-number">${index + 1}</span>
      <span class="screen-title">${screen.title}</span>
    </div>
  `;
  grid.appendChild(card);
});

// Lightbox
const lightbox = document.getElementById("lightbox");
const lightboxScroll = document.getElementById("lightbox-scroll");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxNumber = document.getElementById("lightbox-number");
const lightboxTitle = document.getElementById("lightbox-title");
let currentIndex = 0;

function openLightbox(index) {
  currentIndex = index;
  updateLightbox();
  lightbox.classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  lightbox.classList.remove("open");
  document.body.style.overflow = "";
}

function updateLightbox() {
  const screen = SCREENS[currentIndex];
  lightboxImg.src = screen.src;
  lightboxImg.alt = screen.title;
  lightboxNumber.textContent = currentIndex + 1;
  lightboxTitle.textContent = screen.title;
  lightboxScroll.scrollTop = 0;
}

function showPrev() {
  currentIndex = (currentIndex - 1 + SCREENS.length) % SCREENS.length;
  updateLightbox();
}

function showNext() {
  currentIndex = (currentIndex + 1) % SCREENS.length;
  updateLightbox();
}

grid.addEventListener("click", (e) => {
  const thumb = e.target.closest(".screen-thumb");
  if (thumb) openLightbox(Number(thumb.dataset.index));
});

document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
document.getElementById("lightbox-prev").addEventListener("click", showPrev);
document.getElementById("lightbox-next").addEventListener("click", showNext);

lightbox.addEventListener("click", (e) => {
  if (e.target === lightbox) closeLightbox();
});

document.addEventListener("keydown", (e) => {
  if (!lightbox.classList.contains("open")) return;
  if (e.key === "Escape") closeLightbox();
  if (e.key === "ArrowLeft") showPrev();
  if (e.key === "ArrowRight") showNext();
});

// Approval form
const form = document.getElementById("approval-form");
const result = document.getElementById("approval-result");
const summary = document.getElementById("approval-summary");

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("fullname").value.trim();
  const email = document.getElementById("email").value.trim();
  const position = document.getElementById("position").value.trim();

  const now = new Date();
  const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  summary.innerHTML = `Design approved by <strong>${name}</strong>,<br>${email},<br>${position}<br><br>on ${dateStr} at ${timeStr}`;

  form.hidden = true;
  result.hidden = false;
  result.scrollIntoView({ behavior: "smooth", block: "center" });
});
