(() => {
  const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  window.writeRollingNumber = function (node, text, roll) {
    const previous = node.textContent;
    if (!roll || !previous || motion?.matches) {
      if (previous !== text || node.firstElementChild) node.textContent = text;
      return;
    }
    if (previous === text) return;
    let number = node.firstElementChild;
    if (!number || previous.length !== text.length) {
      number = document.createElement('span');
      number.className = 'rolling-number';
      // Keep one node per place, aligned from the right when the width changes.
      for (let i = 0; i < text.length; i++) {
        number.append(document.createTextNode(previous[i + previous.length - text.length] || ''));
      }
      node.replaceChildren(number);
    }
    for (let i = 0; i < text.length; i++) {
      const cell = number.childNodes[i], digit = text[i], old = cell.textContent;
      if (digit === old) continue;
      if (cell.firstElementChild) {
        // The scenario percentage can change every frame. Keep the roll in
        // flight and update its incoming digit to match the progress bar.
        cell.firstElementChild.textContent = digit;
        continue;
      }
      if (!/\d/.test(digit)) {
        cell.textContent = digit;
        continue;
      }
      const slot = document.createElement('span');
      slot.className = 'rolling-digit';
      const track = document.createElement('span');
      track.className = 'rolling-digit-track';
      track.dataset.previous = old;
      track.textContent = digit;
      slot.append(track);
      cell.replaceWith(slot);
      track.addEventListener('animationend', () => {
        slot.replaceWith(track.textContent);
        if (!number.firstElementChild) number.replaceWith(number.textContent);
      }, {once:true});
    }
  };
})();
