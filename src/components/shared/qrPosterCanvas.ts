import type { QrPosterConfig } from "@/src/components/shared/QrPosterModal";

export type PosterTheme = "classic" | "dark" | "crimson";
export type PosterSize = "a4" | "a5" | "square";

export interface PosterRenderOptions {
  poster: QrPosterConfig;
  theme: PosterTheme;
  size: PosterSize;
  gymName: string;
  logoSrc: string;
  initials: string;
  headline: string;
  subtitle: string;
  fullUrl: string;
  qrSrc: string;
  steps: [string, string, string];
  timings?: string;
  phone?: string;
  showLogo: boolean;
  showUrl: boolean;
  showTimings: boolean;
}

const CANVAS_DIMENSIONS: Record<PosterSize, { width: number; height: number }> = {
  a4: { width: 1240, height: 1754 },
  a5: { width: 1000, height: 1414 },
  square: { width: 1200, height: 1200 },
};

const FONT_SANS = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
const FONT_DISPLAY = '"Barlow Condensed", "Oswald", "Inter", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        let rest = words.slice(i).join(" ");
        while (rest.length > 1 && ctx.measureText(`${rest}…`).width > maxWidth) {
          rest = rest.slice(0, -1).trimEnd();
        }
        lines.push(words.slice(i).join(" ") !== rest ? `${rest}…` : rest);
        return lines;
      }
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const radius = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  spacing: number,
) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * spacing;
  let cursor = cx - total / 2;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + spacing;
  }
  ctx.textAlign = "center";
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadQrImage(qrSrc: string): Promise<HTMLImageElement> {
  const res = await fetch(qrSrc);
  if (!res.ok) throw new Error("Failed to fetch QR SVG");
  const svgText = await res.text();
  // Ensure explicit high-res dimensions so canvas rasterizes cleanly at crisp print quality
  let sizedSvg = svgText;
  if (/width="[^"]*"/i.test(sizedSvg)) {
    sizedSvg = sizedSvg.replace(/width="[^"]*"/i, 'width="1024"');
  } else {
    sizedSvg = sizedSvg.replace("<svg ", '<svg width="1024" ');
  }
  if (/height="[^"]*"/i.test(sizedSvg)) {
    sizedSvg = sizedSvg.replace(/height="[^"]*"/i, 'height="1024"');
  } else {
    sizedSvg = sizedSvg.replace("<svg ", '<svg height="1024" ');
  }
  const blob = new Blob([sizedSvg], { type: "image/svg+xml;charset=utf-8" });
  const blobUrl = URL.createObjectURL(blob);
  try {
    return await loadImage(blobUrl);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function renderStyledPosterBlob(opts: PosterRenderOptions): Promise<Blob> {
  const { width, height } = CANVAS_DIMENSIONS[opts.size];
  const isSquare = opts.size === "square";
  const isA5 = opts.size === "a5";
  const scale = isA5 ? 0.84 : isSquare ? 0.92 : 1;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const isDark = opts.theme === "dark";
  const isCrimson = opts.theme === "crimson";

  // Palette matching QrPosterModal preview exactly
  const bg = isDark ? "#090909" : "#FFFFFF";
  const fg = isDark ? "#FFFFFF" : "#090909";
  const muted = isDark ? "rgba(255,255,255,0.68)" : "#475569";
  const subtleBorder = isDark ? "rgba(255,255,255,0.16)" : "#E2E8F0";
  const stepBg = isDark ? "rgba(255,255,255,0.06)" : "#F8FAFC";
  const stepBorder = isDark ? "rgba(255,255,255,0.12)" : "#E2E8F0";
  const accent = "#E32636";

  // Base background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Outer frame border matching preview theme
  if (isCrimson) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.round(18 * scale);
    ctx.strokeRect(
      Math.round(9 * scale),
      Math.round(9 * scale),
      width - Math.round(18 * scale),
      height - Math.round(18 * scale),
    );
  } else if (isDark) {
    ctx.strokeStyle = "rgba(227,38,54,0.72)";
    ctx.lineWidth = Math.round(6 * scale);
    ctx.strokeRect(
      Math.round(3 * scale),
      Math.round(3 * scale),
      width - Math.round(6 * scale),
      height - Math.round(6 * scale),
    );
  } else {
    ctx.strokeStyle = "rgba(9,9,9,0.10)";
    ctx.lineWidth = Math.round(4 * scale);
    ctx.strokeRect(
      Math.round(2 * scale),
      Math.round(2 * scale),
      width - Math.round(4 * scale),
      height - Math.round(4 * scale),
    );
  }

  // Load QR SVG (required) and gym logo (optional graceful fallback)
  const [qrImg, logoImg] = await Promise.all([
    loadQrImage(opts.qrSrc),
    opts.showLogo ? loadImage(opts.logoSrc).catch(() => null) : Promise.resolve(null),
  ]);

  const cx = width / 2;
  const padX = Math.round(96 * scale);
  let y = 0;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Header section
  if (isCrimson) {
    const bannerH = Math.round((isSquare ? 128 : 162) * scale);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, width, bannerH);

    const upperName = opts.gymName.toUpperCase();
    ctx.font = `700 ${Math.round(48 * scale)}px ${FONT_DISPLAY}`;
    const nameWidth = ctx.measureText(upperName).width;
    const iconSize = logoImg ? Math.round(78 * scale) : 0;
    const gap = logoImg ? Math.round(22 * scale) : 0;
    const totalW = iconSize + gap + nameWidth;
    const startX = cx - totalW / 2;

    if (logoImg) {
      drawRoundedRect(ctx, startX, (bannerH - iconSize) / 2, iconSize, iconSize, Math.round(16 * scale));
      ctx.fillStyle = "#090909";
      ctx.fill();
      const inner = Math.round(8 * scale);
      const ratio = Math.min((iconSize - inner * 2) / logoImg.width, (iconSize - inner * 2) / logoImg.height);
      const dw = logoImg.width * ratio;
      const dh = logoImg.height * ratio;
      ctx.drawImage(
        logoImg,
        startX + (iconSize - dw) / 2,
        (bannerH - dh) / 2,
        dw,
        dh,
      );
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "left";
    ctx.fillText(upperName, startX + iconSize + gap, bannerH / 2 + 2);
    ctx.textAlign = "center";
    y = bannerH + Math.round((isSquare ? 52 : 76) * scale);
  } else {
    y = Math.round((isSquare ? 68 : 96) * scale);
    if (opts.theme === "classic") {
      const barW = Math.round(150 * scale);
      const barH = Math.round(12 * scale);
      drawRoundedRect(ctx, cx - barW / 2, y, barW, barH, barH / 2);
      ctx.fillStyle = accent;
      ctx.fill();
      y += Math.round(52 * scale);
    }

    if (logoImg) {
      const box = Math.round((isSquare ? 100 : 124) * scale);
      drawRoundedRect(ctx, cx - box / 2, y, box, box, Math.round(28 * scale));
      ctx.fillStyle = "#090909";
      ctx.fill();
      if (isDark) {
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.lineWidth = Math.round(3 * scale);
        ctx.stroke();
      }
      const pad = Math.round(14 * scale);
      const ratio = Math.min((box - pad * 2) / logoImg.width, (box - pad * 2) / logoImg.height);
      const dw = logoImg.width * ratio;
      const dh = logoImg.height * ratio;
      ctx.drawImage(logoImg, cx - dw / 2, y + (box - dh) / 2, dw, dh);
      y += box + Math.round(38 * scale);
    }

    ctx.fillStyle = fg;
    ctx.font = `700 ${Math.round((isSquare ? 34 : 40) * scale)}px ${FONT_DISPLAY}`;
    drawTrackedText(ctx, opts.gymName.toUpperCase(), cx, y, Math.round(5 * scale));
    y += Math.round((isSquare ? 54 : 74) * scale);
  }

  // Eyebrow
  ctx.fillStyle = accent;
  ctx.font = `700 ${Math.round(24 * scale)}px ${FONT_SANS}`;
  drawTrackedText(ctx, opts.poster.eyebrow.toUpperCase(), cx, y, Math.round(5.5 * scale));
  y += Math.round((isSquare ? 58 : 78) * scale);

  // Headline
  const headlineText = (opts.headline || opts.poster.title).trim();
  ctx.fillStyle = fg;
  const hSize = Math.round((isSquare ? 58 : 76) * scale);
  ctx.font = `800 ${hSize}px ${FONT_SANS}`;
  const hLines = wrapText(ctx, headlineText, width - padX * 2, 2);
  const hLineH = Math.round(hSize * 1.16);
  for (const line of hLines) {
    ctx.fillText(line, cx, y);
    y += hLineH;
  }

  // Subtitle
  const subText = (opts.subtitle || opts.poster.subtitle).trim();
  ctx.fillStyle = muted;
  const subSize = Math.round((isSquare ? 25 : 30) * scale);
  ctx.font = `400 ${subSize}px ${FONT_SANS}`;
  const subLines = wrapText(ctx, subText, width - padX * 2.4, 2);
  y += Math.round(12 * scale);
  const subLineH = Math.round(subSize * 1.42);
  for (const line of subLines) {
    ctx.fillText(line, cx, y);
    y += subLineH;
  }

  // Optional 5-star row for Google Review Router
  if (opts.poster.showStars) {
    y += Math.round((isSquare ? 22 : 34) * scale);
    ctx.fillStyle = "#F59E0B";
    const starOuter = Math.round((isSquare ? 20 : 25) * scale);
    const starInner = Math.round(starOuter * 0.45);
    const gap = Math.round(starOuter * 2.55);
    for (let i = 0; i < 5; i += 1) {
      drawStar(ctx, cx + (i - 2) * gap, y, starOuter, starInner);
    }
    y += Math.round((isSquare ? 36 : 48) * scale);
  } else {
    y += Math.round((isSquare ? 18 : 34) * scale);
  }

  // Reserve space for footer + steps so QR box always fits harmoniously
  const hasFooter = opts.showTimings && Boolean(opts.timings || opts.phone);
  const footerH = hasFooter ? Math.round(92 * scale) : Math.round(44 * scale);
  const stepsH = isSquare ? 0 : Math.round(196 * scale);
  const urlH = opts.showUrl ? Math.round(58 * scale) : 0;
  const availableForQr = height - y - footerH - stepsH - urlH - Math.round(28 * scale);

  const maxQrBox = Math.round((isSquare ? 500 : 620) * scale);
  const qrBoxSize = Math.max(Math.round(320 * scale), Math.min(maxQrBox, availableForQr));

  const qrBoxY = y + Math.max(0, (availableForQr - qrBoxSize) / 2);
  const qrBoxX = cx - qrBoxSize / 2;

  // Soft shadow behind QR card
  ctx.save();
  ctx.shadowColor = isDark ? "rgba(0,0,0,0.45)" : "rgba(15,23,42,0.12)";
  ctx.shadowBlur = Math.round(36 * scale);
  ctx.shadowOffsetY = Math.round(14 * scale);
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, Math.round(42 * scale));
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.restore();

  // Crisp QR card border
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, Math.round(42 * scale));
  ctx.strokeStyle = "rgba(9,9,9,0.12)";
  ctx.lineWidth = Math.round(4 * scale);
  ctx.stroke();

  // Draw QR SVG inside card
  const qrPad = Math.round(qrBoxSize * 0.075);
  const qrDrawSize = qrBoxSize - qrPad * 2;
  ctx.drawImage(qrImg, qrBoxX + qrPad, qrBoxY + qrPad, qrDrawSize, qrDrawSize);

  // Center initials badge matching preview
  if (opts.showLogo) {
    const badgeSize = Math.round(qrBoxSize * 0.165);
    const bx = cx - badgeSize / 2;
    const by = qrBoxY + qrBoxSize / 2 - badgeSize / 2;
    drawRoundedRect(ctx, bx, by, badgeSize, badgeSize, Math.round(badgeSize * 0.24));
    ctx.fillStyle = "#0F2744";
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = Math.round(6 * scale);
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 ${Math.round(badgeSize * 0.38)}px ${FONT_SANS}`;
    ctx.fillText(opts.initials, cx, qrBoxY + qrBoxSize / 2 + 2);
  }

  let belowY = qrBoxY + qrBoxSize;

  // Optional URL line
  if (opts.showUrl) {
    belowY += Math.round(42 * scale);
    ctx.fillStyle = muted;
    ctx.font = `500 ${Math.round((isSquare ? 20 : 22) * scale)}px ${FONT_MONO}`;
    const urlText = wrapText(ctx, opts.fullUrl, width - padX * 1.8, 1)[0] || opts.fullUrl;
    ctx.fillText(urlText, cx, belowY);
  }

  // 3-step cards (A4 / A5 only, matching live preview)
  if (!isSquare) {
    const stepAreaW = width - padX * 2;
    const gap = Math.round(24 * scale);
    const cardW = (stepAreaW - gap * 2) / 3;
    const cardH = Math.round(132 * scale);
    const stepY = height - footerH - cardH - Math.round(26 * scale);

    for (let i = 0; i < 3; i += 1) {
      const sx = padX + i * (cardW + gap);
      drawRoundedRect(ctx, sx, stepY, cardW, cardH, Math.round(22 * scale));
      ctx.fillStyle = stepBg;
      ctx.fill();
      ctx.strokeStyle = stepBorder;
      ctx.lineWidth = Math.round(2 * scale);
      ctx.stroke();

      const pillR = Math.round(20 * scale);
      ctx.beginPath();
      ctx.arc(sx + cardW / 2, stepY + Math.round(38 * scale), pillR, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `700 ${Math.round(20 * scale)}px ${FONT_SANS}`;
      ctx.fillText(String(i + 1), sx + cardW / 2, stepY + Math.round(39 * scale));

      ctx.fillStyle = fg;
      ctx.font = `600 ${Math.round(22 * scale)}px ${FONT_SANS}`;
      const stepLines = wrapText(ctx, opts.steps[i] || "", cardW - Math.round(24 * scale), 2);
      let sy = stepY + Math.round(88 * scale);
      for (const line of stepLines) {
        ctx.fillText(line, sx + cardW / 2, sy);
        sy += Math.round(26 * scale);
      }
    }
  }

  // Footer line
  if (hasFooter) {
    const dividerY = height - footerH;
    ctx.strokeStyle = subtleBorder;
    ctx.lineWidth = Math.round(2 * scale);
    ctx.beginPath();
    ctx.moveTo(padX, dividerY);
    ctx.lineTo(width - padX, dividerY);
    ctx.stroke();

    const parts: string[] = [];
    if (opts.timings) parts.push(`Open: ${opts.timings}`);
    if (opts.phone) parts.push(`Desk: ${opts.phone}`);
    ctx.fillStyle = muted;
    ctx.font = `500 ${Math.round(23 * scale)}px ${FONT_SANS}`;
    ctx.fillText(parts.join("    •    "), cx, dividerY + Math.round(44 * scale));
  }

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode poster PNG"));
      },
      "image/png",
      1,
    );
  });
}
