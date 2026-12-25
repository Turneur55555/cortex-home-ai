/** Enregistre un bloc de l'écran en PDF A4 (bibliothèques chargées à la demande). */
export async function exportPdf(element: HTMLElement, fileName: string): Promise<void> {
  const { default: html2canvas } = await import("html2canvas");
  const { jsPDF } = await import("jspdf");
  const canvas = await html2canvas(element, {
    backgroundColor: "#0f0f13",
    scale: 2,
    useCORS: true,
  });
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth();
  pdf.addImage(
    canvas.toDataURL("image/png"),
    "PNG",
    0,
    0,
    width,
    (canvas.height * width) / canvas.width,
  );
  pdf.save(fileName);
}
