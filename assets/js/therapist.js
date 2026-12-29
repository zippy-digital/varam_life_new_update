(() => {
  const dialog = document.querySelector(".therapist-certificate-dialog");
  const image = dialog?.querySelector(".therapist-certificate-dialog-image");
  const closeButton = dialog?.querySelector(".therapist-certificate-dialog-close");
  if (!dialog || !image || !closeButton) return;

  document.querySelectorAll(".therapist-certificate-trigger").forEach((button) => {
    button.addEventListener("click", () => {
      image.src = button.dataset.certificateSrc;
      image.alt = button.dataset.certificateAlt || "Accreditation certificate";
      dialog.showModal();
      closeButton.focus();
    });
  });

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
})();
