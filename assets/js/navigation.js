const siteMenu = document.querySelector('.site-menu');
if (siteMenu) {
  document.addEventListener('click', event => {
    if (siteMenu.open && !siteMenu.contains(event.target)) siteMenu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && siteMenu.open) {
      siteMenu.open = false;
      siteMenu.querySelector('summary').focus();
    }
  });
  window.addEventListener('pageshow', () => { siteMenu.open = false; });
  siteMenu.querySelector('nav').addEventListener('click', event => {
    if (event.target.closest('a')) siteMenu.open = false;
  });
}
