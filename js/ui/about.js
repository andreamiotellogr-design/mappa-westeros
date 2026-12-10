// Finestra "Informazioni": si apre da sola a ogni visita, poi dal pulsante "i" in alto a destra.
// Si chiude con la X, con Esc o toccando fuori.

import { CONTACT_EMAIL } from '../config.js';

export function createAbout({ dialog, button }) {
  const contact = dialog.querySelector('#about-contact');
  // La mail si ricompone solo all'apertura: nel codice della pagina non compare mai intera.
  const showContact = () => {
    if (!CONTACT_EMAIL?.length || !contact.hidden) return;
    const [user, domain] = CONTACT_EMAIL.map((part) => [...part].reverse().join(''));
    const email = `${user}\u0040${domain}`;
    const link = document.createElement('a');
    link.href = `mailto:${email}`;
    link.textContent = email;
    contact.replaceChildren('Per informazioni, segnalazioni o se sei un illustratore e vuoi partecipare: ', link);
    contact.hidden = false;
  };

  const open = () => {
    showContact();
    if (!dialog.open) dialog.showModal();
  };
  const close = () => dialog.close();

  button.addEventListener('click', open);
  dialog.querySelector('[data-close]').addEventListener('click', close);
  // un clic sullo sfondo arriva al <dialog> stesso, non al suo contenuto
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => button.focus({ preventScroll: true }));

  // chi arriva da un link condiviso a un luogo o a una casata va subito alla scheda
  if (!location.hash.includes('luogo=') && !location.hash.includes('casata=')) open();
  return { open, close };
}
