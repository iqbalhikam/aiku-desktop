import { describe, expect, it } from "vitest";
import {
  decodeXmlEntities,
  filetimeToUnixMs,
  parseBadgeCount,
  parseToastXml,
  resolveFriendlyApp,
} from "../src/modules/notifications/win-notifications.js";

describe("Windows & WhatsApp Notification Engine", () => {
  it("converts 18-digit 64-bit Windows FILETIME strings without RangeError overflow", () => {
    const ms = filetimeToUnixMs("134406510379965710");
    expect(ms).toBeGreaterThan(1_700_000_000_000);
    expect(Number.isSafeInteger(ms)).toBe(true);
  });

  it("parses real Windows 11 WhatsApp Desktop MSIX group toast XML and strips invisible LRM/RLM marks", () => {
    const realWaXml =
      '<?xml version="1.0" encoding="utf-8"?><toast launch="action=Click"><visual><binding template="ToastGeneric"><text>Kerja</text><text>delva\u200E: Photo\u200E</text><group><subgroup><text hint-style="bodySubtle">✉  30 unread messages</text></subgroup></group><image src="https://static.whatsapp.net/rsrc.php/logo.webp" placement="appLogoOverride"/></binding></visual></toast>';
    const parsed = parseToastXml(realWaXml);
    expect(parsed).not.toBeNull();
    expect(parsed?.sender).toBe("Kerja");
    expect(parsed?.body).toBe("delva: Photo · ✉ 30 unread messages");

    const app = resolveFriendlyApp(
      "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App",
      realWaXml,
      parsed?.attribution ?? "",
      parsed?.sender ?? ""
    );
    expect(app.isWhatsApp).toBe(true);
    expect(app.appName).toBe("WhatsApp");
    expect(app.category).toBe("whatsapp");
  });

  it("detects WhatsApp Web notifications arriving via Chrome or Edge and strips domain noise", () => {
    const xml = `<toast><visual><binding template="ToastGeneric"><text><![CDATA[Siti Aminah]]></text><text><![CDATA[Dokumen &amp; jadwal sudah dikirim ya]]></text><text placement="attribution">web.whatsapp.com</text></binding></visual></toast>`;
    const parsed = parseToastXml(xml);
    expect(parsed).not.toBeNull();
    expect(parsed?.sender).toBe("Siti Aminah");
    expect(parsed?.body).toBe("Dokumen & jadwal sudah dikirim ya");

    const app = resolveFriendlyApp("Chrome", xml, parsed?.attribution ?? "", parsed?.sender ?? "");
    expect(app.isWhatsApp).toBe(true);
    expect(app.appName).toBe("WhatsApp Web");
  });

  it("parses unread badge XML and resolves friendly names for Electron, PowerShell, and Snipping Tool", () => {
    expect(parseBadgeCount('<badge value="19"/>')).toBe(19);
    expect(parseToastXml('<badge value="19"/>')).toBeNull();
    expect(decodeXmlEntities("<![CDATA[Tes &#x2764; &quot;OK&quot;\u200F]]>")).toBe('Tes ❤ "OK"');

    expect(resolveFriendlyApp("electron.app.Antigravity").appName).toBe("Antigravity");
    expect(
      resolveFriendlyApp("{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe")
        .appName
    ).toBe("PowerShell");
    expect(resolveFriendlyApp("Microsoft.ScreenSketch_8wekyb3d8bbwe!App").appName).toBe("Snipping Tool");
  });
});
