// Redesenhar apenas os píxeis visíveis, sem o nome ou os metadados da fotografia original.
export async function prepararFotografia(file: File): Promise<HTMLCanvasElement> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolhe uma fotografia em JPEG, PNG ou WebP.");
  }
  if (file.size > 20_000_000) throw new Error("Escolhe uma fotografia até 20 MB.");
  const imagem = await createImageBitmap(file).catch(() => {
    throw new Error("Não foi possível abrir a imagem. Experimenta outra fotografia.");
  });
  try {
    const escala = Math.min(1, 2200 / Math.max(imagem.width, imagem.height));
    const tela = document.createElement("canvas");
    tela.width = Math.round(imagem.width * escala);
    tela.height = Math.round(imagem.height * escala);
    const ctx = tela.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a fotografia.");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
    return tela;
  } finally {
    imagem.close();
  }
}
