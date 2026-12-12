// SPDX-License-Identifier: AGPL-3.0-only
// 占星符號元件：表格與文字裡用的行內版本，以及圓盤（SVG 內）用的版本。
import { elementOf } from "@/western/constants";
import type { AspectId, PointId } from "@/western/types";
import { ANGLE_LABEL, ASPECT_GLYPHS, POINT_GLYPHS, SIGN_GLYPHS, type GlyphShape } from "./glyphs";

const ELEMENT_CLASS = ["w-fire", "w-earth", "w-air", "w-water"];

export function elementClass(sign: number): string {
  return ELEMENT_CLASS[elementOf(sign)];
}

function InlineGlyph({ shape, className }: { shape: GlyphShape; className?: string }) {
  return (
    <svg className={`w-glyph ${className ?? ""}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={shape.stroke} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      {shape.fill ? <path d={shape.fill} fill="currentColor" /> : null}
    </svg>
  );
}

/** 行星、交點、虛點的符號；軸點以縮寫表示 */
export function PointGlyph({ id }: { id: PointId }) {
  const shape = POINT_GLYPHS[id];
  if (shape) return <InlineGlyph shape={shape} className={`w-point-${id}`} />;
  return (
    <span className="w-angle-label" aria-hidden="true">
      {ANGLE_LABEL[id] ?? id}
    </span>
  );
}

export function SignGlyph({ sign }: { sign: number }) {
  return <InlineGlyph shape={SIGN_GLYPHS[sign]} className={elementClass(sign)} />;
}

export function AspectGlyph({ type }: { type: AspectId }) {
  return <InlineGlyph shape={ASPECT_GLYPHS[type]} className={`w-aspect-${type}`} />;
}

/**
 * 圓盤用：以 (x, y) 為中心、邊長 size 的符號。
 * 線寬以畫面上的粗細指定，不隨符號大小縮放。
 */
export function SvgGlyph({
  shape,
  x,
  y,
  size,
  className,
  strokeWidth = 1.6,
}: {
  shape: GlyphShape;
  x: number;
  y: number;
  size: number;
  className?: string;
  strokeWidth?: number;
}) {
  const scale = size / 24;
  return (
    <g className={className} transform={`translate(${(x - size / 2).toFixed(2)} ${(y - size / 2).toFixed(2)}) scale(${scale.toFixed(4)})`}>
      <path
        d={shape.stroke}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth / scale}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {shape.fill ? <path d={shape.fill} fill="currentColor" /> : null}
    </g>
  );
}
