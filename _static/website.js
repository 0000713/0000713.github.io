// The Homepage photos: one photo stays still; two or more slide, with arrows,
// dots, swiping and a slow automatic advance that pauses under the pointer and never
// runs when the visitor prefers reduced motion. The build writes the photos
// into the page (website/conf.py); this script only moves them.

const SECONDS_PER_PHOTO = 7;
// How far, in pixels, a finger moves sideways before it counts as a swipe.
const SWIPE_DISTANCE = 40;
// The arrows are drawn, not typed: a typed ‹ sits a little low, by an amount that depends on the font.
const PREVIOUS_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6 L9 12 L15 18"/></svg>';
const NEXT_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6 L15 12 L9 18"/></svg>';

function startPhotoSlider(hero) {
  const track = hero.querySelector(".hero-track");
  const photoCount = track.children.length;
  if (photoCount < 2) {
    return;
  }

  // The arrows and one dot per photo.
  hero.insertAdjacentHTML("beforeend", '<button class="hero-arrow prev" aria-label="Previous photo">' + PREVIOUS_ARROW + "</button>");
  hero.insertAdjacentHTML("beforeend", '<button class="hero-arrow next" aria-label="Next photo">' + NEXT_ARROW + "</button>");
  const dotRow = document.createElement("div");
  dotRow.className = "hero-dots";
  for (let photoNumber = 1; photoNumber <= photoCount; photoNumber++) {
    dotRow.insertAdjacentHTML("beforeend", `<button aria-label="Photo ${photoNumber}"></button>`);
  }
  hero.appendChild(dotRow);
  const dots = dotRow.querySelectorAll("button");

  // The photos go round in a loop. A copy of the last photo stands before the first one, and a copy of the
  // first after the last one, so passing an end still slides in the same direction, onto the copy. Once
  // there, the row jumps, unseen, to the photo itself.
  const firstPhoto = track.firstElementChild;
  const lastPhoto = track.lastElementChild;
  track.prepend(lastPhoto.cloneNode());
  track.append(firstPhoto.cloneNode());

  let shownPhoto = 0;
  let timer = null;

  // Move the row to a photo, counting from 0: -1 is the copy before the first, photoCount the copy after the last.
  function moveRow(photoIndex) {
    track.style.transform = `translateX(-${(photoIndex + 1) * 100}%)`;
  }

  // Put the row on the shown photo at once, without sliding: from its copy, nothing is seen to change.
  function jumpToShownPhoto() {
    track.style.transition = "none";
    moveRow(shownPhoto);
    track.getBoundingClientRect(); // makes the browser apply the jump before sliding is turned on again
    track.style.transition = "";
  }
  track.addEventListener("transitionend", jumpToShownPhoto);

  // Slide to one photo (counting from 0, or one step past either end) and light its dot.
  function showPhoto(photoIndex) {
    if (photoIndex === shownPhoto) {
      return;
    }
    jumpToShownPhoto(); // in case the last slide has not finished
    moveRow(photoIndex);
    shownPhoto = (photoIndex + photoCount) % photoCount;
    lightDot();
  }

  function lightDot() {
    for (let dotIndex = 0; dotIndex < photoCount; dotIndex++) {
      dots[dotIndex].classList.toggle("on", dotIndex === shownPhoto);
    }
  }

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // (Re)start the automatic advance, unless the pointer is on the photo or the visitor prefers reduced motion.
  function restartTimer() {
    clearInterval(timer);
    if (!prefersReducedMotion && !hero.matches(":hover")) {
      timer = setInterval(function () { showPhoto(shownPhoto + 1); }, SECONDS_PER_PHOTO * 1000);
    }
  }

  hero.querySelector(".prev").addEventListener("click", function () {
    showPhoto(shownPhoto - 1);
    restartTimer();
  });
  hero.querySelector(".next").addEventListener("click", function () {
    showPhoto(shownPhoto + 1);
    restartTimer();
  });
  dots.forEach(function (dot, dotIndex) {
    dot.addEventListener("click", function () {
      showPhoto(dotIndex);
      restartTimer();
    });
  });
  // On a touch screen: a swipe to the left shows the next photo, to the right the previous one.
  // A finger that moves more up or down than sideways is scrolling the page, not swiping. Two fingers zoom the
  // page, and on a zoomed page one finger moves around it.
  let touchStart = null;
  hero.addEventListener("touchstart", function (event) {
    const pageIsZoomed = window.visualViewport.scale > 1.05;
    touchStart = null;
    if (event.touches.length === 1 && !pageIsZoomed) {
      touchStart = event.touches[0];
    }
  }, { passive: true });
  hero.addEventListener("touchend", function (event) {
    if (touchStart === null) {
      return;
    }
    const movedRight = event.changedTouches[0].clientX - touchStart.clientX;
    const movedDown = event.changedTouches[0].clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(movedRight) < SWIPE_DISTANCE || Math.abs(movedRight) < Math.abs(movedDown)) {
      return;
    }
    if (movedRight < 0) {
      showPhoto(shownPhoto + 1);
    } else {
      showPhoto(shownPhoto - 1);
    }
    restartTimer();
  });
  hero.addEventListener("mouseenter", function () { clearInterval(timer); });
  hero.addEventListener("mouseleave", restartTimer);

  jumpToShownPhoto();
  lightDot();
  restartTimer();
}

// The Copy button of a Publication's Cite block: it copies the BibTeX and
// says "Copied" for two seconds. The pages open from the file system too, so
// when the browser refuses the clipboard there, the text is copied the old
// way: selected in a hidden text box.
function copyBySelecting(text) {
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.opacity = "0";
  document.body.appendChild(textArea);
  textArea.select();
  document.execCommand("copy");
  textArea.remove();
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(function () { copyBySelecting(text); });
  }
  copyBySelecting(text);
  return Promise.resolve();
}

function startCopyButton(button) {
  const block = button.parentElement.querySelector("pre");
  button.addEventListener("click", function () {
    copyText(block.innerText).then(function () {
      button.textContent = "Copied";
      setTimeout(function () { button.textContent = "Copy"; }, 2000);
    });
  });
}

// The Homepage's top bar on tablets and phones: it shows the name only once
// the big title, which is the same name, has scrolled away under the bar.
// This marks the bar; website.css fades the name in and out.
function showNameAfterTitle(topBar, title) {
  const barHeight = topBar.offsetHeight;
  const observer = new IntersectionObserver(function (entries) {
    const latest = entries[entries.length - 1];
    // Out of view above, not below: on a phone held sideways the title starts below the window.
    const titleIsAbove = !latest.isIntersecting && latest.boundingClientRect.top < barHeight;
    topBar.classList.toggle("past-title", titleIsAbove);
  }, { rootMargin: `-${barHeight}px 0px 0px 0px` });
  observer.observe(title);
}

// A click on a section in "On this page", or on a heading's ¶, slides the page quickly to that section.
// Browsers have a smooth scroll of their own (Furo turns it on), but its speed cannot be set, and it is slow.
const SLIDE_MILLISECONDS = 200;

function slidePage(startHeight, endHeight) {
  const startTime = performance.now();
  function moveOneStep() {
    const progress = Math.min((performance.now() - startTime) / SLIDE_MILLISECONDS, 1);
    const slowingDown = 1 - (1 - progress) ** 3; // fast at first, gentle at the end
    window.scrollTo(0, startHeight + (endHeight - startHeight) * slowingDown);
    if (progress < 1) {
      requestAnimationFrame(moveOneStep);
    }
  }
  moveOneStep();
}

function startSectionLink(link) {
  link.addEventListener("click", function (event) {
    const section = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey; // in a new tab or window
    if (section === null || opensElsewhere) {
      return;
    }
    event.preventDefault();
    const startHeight = window.scrollY;
    location.hash = link.hash; // highlights the heading and lets the Back button return
    section.scrollIntoView(); // the page jumps there, unseen: the slide starts from where it was
    const endHeight = window.scrollY;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      slidePage(startHeight, endHeight);
    }
  });
}

document.addEventListener("DOMContentLoaded", function () {
  const hero = document.querySelector(".hero");
  if (hero) {
    startPhotoSlider(hero);
    showNameAfterTitle(document.querySelector(".mobile-header"), document.querySelector("h1"));
  }
  document.querySelectorAll(".copy-button").forEach(startCopyButton);
  document.querySelectorAll(".toc-tree a, .headerlink").forEach(startSectionLink);
});
