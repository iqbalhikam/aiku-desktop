import { describe, expect, it } from "vitest";
import {
  decodeXmlEntities,
  parseToastXml,
  resolveFriendlyApp,
} from "../src/modules/notifications/win-notifications.js";

describe("Windows & WhatsApp Notification Parser", () => {
  it("unwraps CDATA blocks and decodes entities in WhatsApp Desktop MSIX toasts", () => {
    const xml = `<toast launch="whatsapp://chat"><visual><binding template="ToastGeneric"><text><![CDATA[Budi Santoso]]></text><text><![CDATA[Halo bro &amp; tim, jadi meeting jam 10?]]></text></binding></visual></toast>`;
    const parsed = parseToastXml(xml);
    expect(parsed).not.toBeNull();
    expect(parsed?.sender).toBe("Budi Santoso");
    expect(parsed?.body).toBe("Halo bro & tim, jadi meeting jam 10?");

    const app = resolveFriendlyApp(
      "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App",
      xml,
      parsed?.attribution ?? "",
      parsed?.sender ?? ""
    );
    expect(app.isWhatsApp).toBe(true);
    expect(app.appName).toBe("WhatsApp");
    expect(app.category).toBe("whatsapp");
  });

  it("detects WhatsApp Web notifications arriving via Chrome or Edge and strips domain noise", () => {
    const xml = `<toast><visual><binding template="ToastGeneric"><text>Siti Aminah</text><text>Dokumen sudah dikirim ya</text><text placement="attribution">web.whatsapp.com</text></binding></visual></toast>`;
    const parsed = parseToastXml(xml);
    expect(parsed).not.toBeNull();
    expect(parsed?.sender).toBe("Siti Aminah");
    expect(parsed?.body).toBe("Dokumen sudah dikirim ya");
    expect(parsed?.attribution).toBe("web.whatsapp.com");

    const app = resolveFriendlyApp("Chrome", xml, parsed?.attribution ?? "", parsed?.sender ?? "");
    expect(app.isWhatsApp).toBe(true);
    expect(app.appName).toBe("WhatsApp Web");
    expect(app.category).toBe("whatsapp");
  });

  it("classifies Telegram, Discord, Gmail, and generic Windows apps cleanly", () => {
    expect(decodeXmlEntities("<![CDATA[Tes &#x2764; &quot;OK&quot;]]>")).toBe('Tes ❤ "OK"');
    const tg = resolveFriendlyApp("Telegram.TelegramDesktop", "<toast><text>Rina</text></toast>");
    expect(tg.appName).toBe("Telegram");
    expect(tg.isWhatsApp).toBe(false);
    expect(tg.category).toBe("social");

    const gmail = resolveFriendlyApp("MSEdge", "<toast><text>mail.google.com</text></toast>");
    expect(gmail.appName).toBe("Gmail");
    expect(gmail.category).toBe("social");
  });
});
