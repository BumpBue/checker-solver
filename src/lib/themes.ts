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
    nameEn: 'Tournament Green',
    nameTh: 'เขียวทัวร์นาเมนต์',
    lightSquare: '#e6ede0',
    darkSquare: '#23533d',
    coordLight: '#1c4432',
    coordDark: '#d9eadf',
    boardBorder: '#163627',
  },
  walnut: {
    id: 'walnut',
    nameEn: 'Classic Wood',
    nameTh: 'ไม้วอลนัท',
    lightSquare: '#ebd8b8',
    darkSquare: '#6f4328',
    coordLight: '#5a341d',
    coordDark: '#f4e6cf',
    boardBorder: '#432514',
  },
  slate: {
    id: 'slate',
    nameEn: 'Slate Dark',
    nameTh: 'สเลทเข้ม',
    lightSquare: '#cbd5e1',
    darkSquare: '#334155',
    coordLight: '#1e293b',
    coordDark: '#e2e8f0',
    boardBorder: '#1e293b',
  },
};
