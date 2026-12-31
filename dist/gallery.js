import { freshPiece, clays } from './clay.js';
import { difficulty, exercises } from './practice.js';
import { icon } from './icons.js';

const $ = (s) => document.querySelector(s);
const modal = $('#modal'),
  content = $('#content');
function openVault() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('forma', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore('works', { keyPath: 'id', autoIncrement: true });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
async function vault(action, item) {
  const db = await openVault();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('works', action === 'getAll' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('works');
      const request = action === 'getAll' ? store.getAll() : store[action](item);
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
function heading(label, title) {
  return '<div class="eyebrow"><i></i>' + label + '</div><h2 id="dialog-title">' + title + '</h2>';
}
function action(id, text, primary = false, art = '') {
  return (
    '<button id="' +
    id +
    '" class="capsule' +
    (primary ? ' primary' : '') +
    '">' +
    (art ? icon(art) : '') +
    text +
    '</button>'
  );
}
export function setupGallery({ getPiece, replace, studio, toast, start }) {
  function show(html, type = '') {
    studio.pause(true);
    modal.className = type;
    content.innerHTML = html;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  const close = () => modal.close();
  modal.onclose = () => {
    studio.pause(false);
    content.replaceChildren();
  };
  $('.x').onclick = close;
  modal.addEventListener('click', (e) => {
    const b = modal.getBoundingClientRect();
    if (
      e.target === modal &&
      (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
    )
      close();
  });
  $('#reset').onclick = () => {
    show(
      heading('Studio', 'Start over?') +
        '<p>Return to a fresh piece of clay. Your saved pieces will stay in the gallery.</p><div class="row">' +
        action('cancel', 'Cancel') +
        action('fresh', 'Start over', true) +
        '</div>',
    );
    $('#cancel').onclick = close;
    $('#fresh').onclick = () => {
      replace(freshPiece());
      close();
    };
  };
  function complete() {
    show(
      heading('Lesson complete', 'You threw a pot') +
        '<p>You centered the mound, opened the floor, raised the walls and shaped the belly. Keep working on this piece with the tools below.</p>' +
        '<p><strong>Next in a studio</strong></p><p>While the clay is wet, smooth the wall and level the rim. Let the piece firm up to leather-hard before trimming the foot and carving. Let it dry completely before the first firing.</p>' +
        '<p>Here you can preview paint and glaze immediately. In the studio, glaze is usually applied to bisque-fired clay and fired again.</p>' +
        '<div class="row">' +
        action('more', 'Repeat lesson') +
        action('back', 'Keep working', true) +
        '</div>',
    );
    $('#more').onclick = () => {
      close();
      start('center');
    };
    $('#back').onclick = close;
  }
  $('#guide').onclick = () => {
    show(
      heading('Studio guide', 'Learn to throw') +
        '<p>Jump straight into any exercise. Each one loads clay at the right stage. Undo brings your previous piece back.</p>' +
        '<div class="exercises">' +
        Object.entries(exercises)
          .map(
            ([key, name], i) =>
              '<button data-exercise="' +
              key +
              '"><span>0' +
              (i + 1) +
              '</span>' +
              name +
              '<small>' +
              difficulty[name.toLowerCase()] +
              '</small></button>',
          )
          .join('') +
        '</div>' +
        '<p>Easy, Medium and Hard describe how precisely you need to control the gesture on this wheel.</p>' +
        '<p>Turn on <strong>Hands</strong> at the top of the studio to follow each exercise, plus Pinch and Smooth. <strong>Cutaway</strong> marks both contact points with rings. Open and Widen show the cutaway automatically.</p>' +
        '<p>Aim to keep the <strong>pressure marker</strong> in the target band. The band shifts with the technique and gets lighter near the rim. If the pot wobbles, ease off and let it settle.</p>' +
        `<details>
          <summary>Where to place your hands</summary>
          <p>Brace your forearms and keep your hands connected. Let the wheel bring the clay to you. These positions suit a counterclockwise wheel. On a clockwise studio wheel, mirror the hands and work on the opposite side.</p>
          <p><strong>Center</strong> with the heel of your left palm pressing firmly into the side and your right hand steadying the top. Hold still for two turns, then ease off.</p>
          <p><strong>Open</strong> with your left index fingertip at the very center. Cup the side with your right hand and press straight down slowly. Lift off to check the depth. Try to leave a 7–11 mm floor.</p>
          <p><strong>Widen</strong> by drawing that fingertip outward across the floor. Keep it level and support the outside with your right palm. Aim for a 60–70 mm opening.</p>
          <p><strong>Pull</strong> from the base. The hands follow your cursor around the pot. Start on the right side. Set your left middle finger inside and your right middle fingertip slightly lower outside. Bring the pads level as you rise. Squeeze gently and lift both together. Slow the wheel as the pot grows and soften your touch just below the rim.</p>
          <p><strong>Shape</strong> at your chosen height. To round the belly, press outward with the inside finger and let the outside finger follow. Reverse the pressure to narrow the neck.</p>
          <p><strong>Pinch</strong> a groove with a light squeeze between the two finger pads. Stay at one height for a turn, then release gradually.</p>
          <p><strong>Smooth</strong> with a featherlight sweep of the outside finger pads over the ridges. Support the same spot from inside.</p>
        </details>` +
        '<details><summary>Controls and shortcuts</summary><p>Drag the background to rotate. Click the rpm value to change speed. Pause for details, or spin to carve and paint bands. Use Finish piece to save a copy here or download a portrait.</p><p>1–9 and 0 select techniques. Focus the wheel with Tab. Space toggles spin. Arrow keys advance mound exercises. On a vessel, up and down change the working height or pull and trim. Left and right apply the tool. Shift with an arrow rotates. Use Ctrl or Cmd + Z to undo.</p></details>' +
        '<details><summary>What is simulated?</summary><p>The hands demonstrate one way to work. The marker estimates relative pressure from your movement and contact with the clay. A pressure-sensitive pen also supplies a reading. The meter cannot measure the force of each finger.</p><p>The model tracks clay volume, wall thickness, the weight above each band and wheel speed. Excessive force, poor support or thin walls can cause failure.</p><p>Measurements and failure thresholds are practice targets. Real clay also depends on moisture, body composition and hand support. Drying, carving depth, glaze chemistry and firing are not modeled. Paint and glaze preview a finished surface.</p></details>' +
        `<details>
          <summary>Further reading</summary>
          <p><a href="https://ceramicartsnetwork.org/pottery-making-illustrated/pottery-making-illustrated-article/Skilled-Centering" target="_blank" rel="noopener">Skilled Centering</a></p>
          <p><a href="https://ceramicartsnetwork.org/daily/article/wheel-throwing-in-cross-section/" target="_blank" rel="noopener">Wheel Throwing in Cross Section</a></p>
          <p><a href="https://human.libretexts.org/Courses/Coalinga_College/Introduction_to_Ceramics_Studio/07%3A_The_Potters_Wheel/7.03%3A_Opening_and_Pulling_Walls" target="_blank" rel="noopener">Opening and Pulling Walls</a></p>
          <p><a href="https://ceramicartsnetwork.org/daily/article/six-top-tips-for-beginners-learning-how-to-wheel-throw" target="_blank" rel="noopener">Six Best Tips for Beginners Learning How to Wheel Throw</a></p>
        </details>`,
    );
    for (const button of content.querySelectorAll('[data-exercise]'))
      button.onclick = () => {
        close();
        start(button.dataset.exercise);
      };
  };
  function download(image, name) {
    const link = document.createElement('a');
    link.download = (name.trim() || 'Forma').replace(/[^a-zA-Z0-9 _-]/g, '_') + '.png';
    link.href = image;
    link.click();
  }
  $('#finish').onclick = () => {
    const piece = getPiece(),
      angle = studio.direction();
    const portrait = studio.portrait().toDataURL('image/png');
    show(
      heading('Final piece', 'Your vessel') +
        '<img class="portrait" alt="Your finished ceramic vessel">' +
        '<form><label for="piece-name">Piece name</label><input id="piece-name" autocomplete="off" type="text" placeholder="Untitled vessel" maxlength="48">' +
        '<div class="row">' +
        action('download', 'Download', false, 'download') +
        action('save', 'Save to gallery', true) +
        '</div><p id="notice"></p></form>',
      'final',
    );
    $('.portrait').src = portrait;
    $('#download').type = 'button';
    $('#download').onclick = () => download(portrait, $('#piece-name').value);
    $('#content form').onsubmit = async (e) => {
      e.preventDefault();
      const name = $('#piece-name').value.trim() || 'Untitled vessel';
      const form = e.target;
      $('#save').disabled = true;
      try {
        await vault('add', { name, piece, angle, portrait });
        if (form.isConnected) {
          show(
            heading('In your gallery', 'Piece saved') +
              '<img class="portrait" alt="Saved piece"><p>Your vessel is saved in this browser.</p><div class="row">' +
              action('edit', 'Back to studio') +
              action('another', 'New piece', true, 'plus') +
              '</div>',
            'final',
          );
          $('.portrait').src = portrait;
          $('#edit').onclick = close;
          $('#another').onclick = () => {
            replace(freshPiece());
            close();
          };
        }
      } catch {
        if (form.isConnected) {
          $('#save').disabled = false;
          $('#notice').textContent = 'Storage is unavailable or full. Download the image to keep a copy.';
        }
      }
    };
  };
  async function gallery() {
    const title = heading('Collection', 'Gallery');
    show(title + '<p>Opening your gallery…</p>', 'gallery');
    const state = content.firstElementChild;
    let works;
    try {
      works = await vault('getAll');
    } catch {
      if (state.isConnected)
        show(
          title +
            '<p>Local storage is unavailable in this browser. You can still download a finished piece.</p>',
        );
      return;
    }
    if (!state.isConnected) return;
    if (!works.length) {
      show(
        title +
          '<p>Your gallery is empty. Choose Finish piece at the wheel to save a vessel in this browser.</p><div class="row">' +
          action('back', 'Back to studio', true) +
          '</div>',
      );
      $('#back').onclick = close;
      return;
    }
    show(title + '<p>Saved in this browser</p><div id="collection"></div>', 'gallery');
    for (const work of works.reverse()) {
      const card = document.createElement('button');
      card.className = 'card';
      card.innerHTML = '<img alt=""><strong></strong><small></small>';
      card.querySelector('img').src = work.portrait;
      card.querySelector('strong').textContent = work.name;
      card.querySelector('small').textContent = clays[work.piece.clay][0];
      card.onclick = () => detail(work);
      $('#collection').append(card);
    }
  }
  function detail(work) {
    show(
      heading('Gallery', '') +
        '<img class="portrait" alt="Saved ceramic">' +
        '<div class="row">' +
        action('all', 'Gallery') +
        '<button class="round" id="remove" aria-label="Delete">' +
        icon('trash') +
        '</button><button class="round" id="export" aria-label="Download">' +
        icon('download') +
        '</button>' +
        action('load', 'Edit copy', true) +
        '</div>',
      'final',
    );
    $('#dialog-title').textContent = work.name;
    $('.portrait').src = work.portrait;
    $('#export').onclick = () => download(work.portrait, work.name);
    $('#all').onclick = gallery;
    $('#load').onclick = () => {
      replace(work.piece, work.angle);
      close();
      toast('Copy opened on the wheel');
    };
    $('#remove').onclick = () => {
      show(
        heading('Gallery', 'Delete piece?') +
          '<p>This permanently removes the saved copy from your gallery.</p><div class="row">' +
          action('cancel', 'Cancel') +
          action('confirm', 'Delete', true) +
          '</div>',
      );
      $('#cancel').onclick = () => detail(work);
      $('#confirm').onclick = async () => {
        try {
          await vault('delete', work.id);
          gallery();
        } catch {
          close();
          toast('Could not remove this piece.');
        }
      };
    };
  }
  $('#gallery').onclick = gallery;
  return { complete };
}
