import AdmZip from "adm-zip";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import {
  buildDocxFromPages,
  buildPptxFromPages,
  buildXlsxFromPages,
  runDocForgePdf,
} from "../src/modules/ledge-system/docforge-pdf.js";

async function createSamplePdfBase64(pageTexts: string[]): Promise<string> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of pageTexts) {
    const page = doc.addPage([595, 842]);
    page.drawText(text, { x: 48, y: 760, size: 14, font });
  }
  const bytes = await doc.save();
  return Buffer.from(bytes).toString("base64");
}

// 1x1 pixel valid PNG
const TINY_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

describe("DocForge PDF — 17-in-1 Local Converter & Editor Suite", () => {
  it("merges, splits, removes pages, rotates, watermarks, adds page numbers, and compresses PDFs", async () => {
    const pdf1 = await createSamplePdfBase64(["Halaman Satu", "Halaman Dua"]);
    const pdf2 = await createSamplePdfBase64(["Halaman Tiga"]);

    const merged = await runDocForgePdf({
      action: "merge",
      files: [
        { name: "a.pdf", base64: pdf1 },
        { name: "b.pdf", base64: pdf2 },
      ],
    });
    expect(merged.pageCount).toBe(3);

    const split = await runDocForgePdf({
      action: "split",
      files: [{ name: "merged.pdf", base64: merged.fileBase64 }],
      rangeSpec: "1, 3",
    });
    expect(split.pageCount).toBe(2);

    const removed = await runDocForgePdf({
      action: "remove_pages",
      files: [{ name: "merged.pdf", base64: merged.fileBase64 }],
      rangeSpec: "2",
    });
    expect(removed.pageCount).toBe(2);

    const rotated = await runDocForgePdf({
      action: "rotate",
      files: [{ name: "merged.pdf", base64: merged.fileBase64 }],
      angle: 90,
    });
    const rotDoc = await PDFDocument.load(Buffer.from(rotated.fileBase64, "base64"));
    expect(rotDoc.getPage(0).getRotation().angle).toBe(90);

    const wm = await runDocForgePdf({
      action: "watermark",
      files: [{ name: "merged.pdf", base64: merged.fileBase64 }],
      watermarkText: "RAHASIA",
    });
    expect(wm.outputBytes).toBeGreaterThan(200);

    const numbered = await runDocForgePdf({
      action: "page_numbers",
      files: [{ name: "merged.pdf", base64: merged.fileBase64 }],
    });
    expect(numbered.pageCount).toBe(3);

    const compressed = await runDocForgePdf({
      action: "compress",
      files: [{ name: "merged.pdf", base64: merged.fileBase64 }],
    });
    expect(compressed.pageCount).toBe(3);
  });

  it("converts JPG/PNG and HTML to PDF cleanly", async () => {
    const fromImg = await runDocForgePdf({
      action: "jpg_to_pdf",
      files: [{ name: "foto.png", base64: TINY_PNG_B64 }],
      pageOrientation: "portrait",
    });
    expect(fromImg.mimeType).toBe("application/pdf");
    expect(fromImg.pageCount).toBe(1);

    const fromHtml = await runDocForgePdf({
      action: "html_to_pdf",
      files: [],
      htmlContent: "<!doctype html><html><body><h1>Laporan DocForge</h1><p>Halo dunia</p></body></html>",
    });
    expect(fromHtml.mimeType).toBe("application/pdf");
    expect(Buffer.from(fromHtml.fileBase64, "base64").subarray(0, 5).toString("ascii")).toBe("%PDF-");
  }, 15_000);

  it("converts PDF to Word (.docx), PowerPoint (.pptx), Excel (.xlsx), and PDF/A-1b", async () => {
    const samplePdf = await createSamplePdfBase64([
      "Laporan Penjualan 2026\nProduk   Qty   Total\nLaptop   10   150000",
      "Kesimpulan\nTarget tercapai 100%",
    ]);

    const toWord = await runDocForgePdf({
      action: "pdf_to_word",
      files: [{ name: "laporan.pdf", base64: samplePdf }],
    });
    expect(toWord.fileName).toBe("laporan.docx");
    const docxZip = new AdmZip(Buffer.from(toWord.fileBase64, "base64"));
    const docXml = docxZip.getEntry("word/document.xml")?.getData().toString("utf8") ?? "";
    expect(docXml).toContain("Laporan Penjualan 2026");

    const toPpt = await runDocForgePdf({
      action: "pdf_to_ppt",
      files: [{ name: "laporan.pdf", base64: samplePdf }],
    });
    expect(toPpt.fileName).toBe("laporan.pptx");
    const pptZip = new AdmZip(Buffer.from(toPpt.fileBase64, "base64"));
    expect(pptZip.getEntry("ppt/slides/slide1.xml")).not.toBeNull();
    expect(pptZip.getEntry("ppt/slides/slide2.xml")).not.toBeNull();

    const toExcel = await runDocForgePdf({
      action: "pdf_to_excel",
      files: [{ name: "laporan.pdf", base64: samplePdf }],
    });
    expect(toExcel.fileName).toBe("laporan.xlsx");
    const xlsxZip = new AdmZip(Buffer.from(toExcel.fileBase64, "base64"));
    const sh1 = xlsxZip.getEntry("xl/worksheets/sheet1.xml")?.getData().toString("utf8") ?? "";
    expect(sh1).toContain("Laptop");

    const toPdfa = await runDocForgePdf({
      action: "pdf_to_pdfa",
      files: [{ name: "laporan.pdf", base64: samplePdf }],
    });
    expect(toPdfa.fileName).toBe("laporan-PDFA.pdf");
    const pdfaRaw = Buffer.from(toPdfa.fileBase64, "base64").toString("latin1");
    expect(pdfaRaw).toContain("pdfaid:part");
    expect(pdfaRaw).toContain("pdfaid:conformance");
  });

  it("converts Word (.docx), PowerPoint (.pptx), and Excel (.xlsx / .csv) back to PDF", async () => {
    const docxBuf = buildDocxFromPages(["Judul Dokumen Word\nParagraf isi uji coba DocForge."]);
    const pptxBuf = buildPptxFromPages(["Slide Utama\nPoin pertama\nPoin kedua"]);
    const xlsxBuf = buildXlsxFromPages(["Nama   Nilai\nAndi   95"]);

    const wPdf = await runDocForgePdf({
      action: "word_to_pdf",
      files: [{ name: "memo.docx", base64: docxBuf.toString("base64") }],
    });
    expect(Buffer.from(wPdf.fileBase64, "base64").subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const pPdf = await runDocForgePdf({
      action: "ppt_to_pdf",
      files: [{ name: "deck.pptx", base64: pptxBuf.toString("base64") }],
    });
    expect(Buffer.from(pPdf.fileBase64, "base64").subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const xPdf = await runDocForgePdf({
      action: "excel_to_pdf",
      files: [{ name: "data.xlsx", base64: xlsxBuf.toString("base64") }],
    });
    expect(Buffer.from(xPdf.fileBase64, "base64").subarray(0, 5).toString("ascii")).toBe("%PDF-");

    const csvPdf = await runDocForgePdf({
      action: "excel_to_pdf",
      files: [{ name: "rekap.csv", base64: Buffer.from("Item,Harga\nKopi,25000\nTeh,15000", "utf8").toString("base64") }],
    });
    expect(Buffer.from(csvPdf.fileBase64, "base64").subarray(0, 5).toString("ascii")).toBe("%PDF-");
  }, 30_000);
});
