import { renderIcon } from "../render-icon";

export function GET() {
  return renderIcon(96, { glyph: "minus", rounded: true });
}
