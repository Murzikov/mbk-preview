const wide = matchMedia('(min-width:671px)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const options = [...document.querySelectorAll('.option')];
const resizing = new Map();
document.documentElement.classList.add('assembly-motion');
let chosen = options.find(option => option.open) || null;
let outgoing = null;
function settleOptions() {
  if (wide.matches && !chosen) chosen = options[0];
  for (const option of options) {
    resizing.get(option)?.cancel();
    option.classList.remove('resizing');
    delete option.dataset.collapsing;
    option.open = option === chosen;
  }
  resizing.clear();
  outgoing?.remove();
  outgoing = null;
}
function changeMobilePanel(option, open) {
  const start = option.getBoundingClientRect().height;
  resizing.get(option)?.cancel();
  option.open = open;
  const end = option.getBoundingClientRect().height;
  if (reduceMotion.matches || !option.animate || Math.abs(end-start)<1) {
    resizing.delete(option);
    option.classList.remove('resizing');
    delete option.dataset.collapsing;
    return;
  }
  option.open = true;
  option.classList.add('resizing');
  option.toggleAttribute('data-collapsing', !open);
  const animation = option.animate([{height:start+'px'}, {height:end+'px'}],
    {duration:240, easing:'cubic-bezier(.24,.72,.24,1)'});
  resizing.set(option,animation);
  animation.onfinish = () => {
    if (resizing.get(option)!==animation) return;
    option.open = option===chosen;
    option.classList.remove('resizing');
    delete option.dataset.collapsing;
    resizing.delete(option);
  };
}
function changeDesktopPanel(previous) {
  outgoing?.remove();
  outgoing = null;
  if (previous && !reduceMotion.matches && previous.animate) {
    const overlay = previous.querySelector('.sample').cloneNode(true);
    overlay.classList.add('photo-out');
    overlay.setAttribute('aria-hidden','true');
    previous.parentElement.prepend(overlay);
    outgoing = overlay;
    const fade=overlay.animate([{opacity:1},{opacity:0}],{duration:190,easing:'ease-out'});
    fade.onfinish=()=>{overlay.remove();if(outgoing===overlay)outgoing=null;};
  }
  for(const option of options) option.open = option === chosen;
}
options.forEach(option => {
  option.removeAttribute('name');
  option.querySelector('summary').addEventListener('click', event => {
    event.preventDefault();
    const previous = chosen;
    if (wide.matches && previous === option) return;
    chosen = previous === option ? null : option;
    if (wide.matches) changeDesktopPanel(previous);
    else {
      if(previous) changeMobilePanel(previous,false);
      if(chosen) changeMobilePanel(chosen,true);
    }
  });
});
settleOptions();
wide.addEventListener('change', settleOptions);
reduceMotion.addEventListener('change',settleOptions);
if ('IntersectionObserver' in window && !reduceMotion.matches) {
  const photos = new IntersectionObserver(entries=>{
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('photo-in-view');
      photos.unobserve(entry.target);
    }
  },{threshold:.12});
  document.querySelectorAll('.rig-photos,.contact-water').forEach(el=>photos.observe(el));
}
