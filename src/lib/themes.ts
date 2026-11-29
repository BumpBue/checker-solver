export type BoardThemeId = 'emerald' | 'walnut' | 'slate';

export interface BoardTheme {
  id: BoardThemeId;
  nameEn: string;
  nameTh: string;
  lightSquare: string;
  darkSquare: string;
  coordLight: string;
  coordDark: string;
  boardBorder: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  emerald: {
    id: 'emerald',
    nameEn: 'Tournament Emerald',
    nameTh: 'เขียวมรกตทัวร์นาเมนต์',
    lightSquare: '#e8eedf',
    darkSquare: '#23533d',
    coordLight: '#23533d',
    coordDark: '#d5e5d8',
    boardBorder: '#153425',
  },
  walnut: {
    id: 'walnut',
    nameEn: 'Classic Walnut Wood',
    nameTh: 'ไม้วอลนัทคลาสสิก',
    lightSquare: '#ecd8b8',
    darkSquare: '#76482b',
    coordLight: '#76482b',
    coordDark: '#f2e2c8',
    boardBorder: '#472816',
  },
  slate: {
    id: 'slate',
    nameEn: 'Midnight Slate',
    nameTh: 'สเลทมิดไนท์',
    lightSquare: '#cbd5e1',
    darkSquare: '#1e293b',
    coordLight: '#334155',
    coordDark: '#94a3b8',
    boardBorder: '#0f172a',
  },
};
