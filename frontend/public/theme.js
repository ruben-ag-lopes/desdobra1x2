try {
  const theme = localStorage.getItem("desdobra1x2.tema");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {
  // A preferência do sistema continua disponível quando o armazenamento está bloqueado.
}
