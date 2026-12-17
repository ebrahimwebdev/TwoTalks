export type ChatMode = 'video' | 'text';
export type RegionChoice = 'bangladesh';
export type GenderIdentity = 'male' | 'female';

export type ChatPhase = 'landing' | 'setup' | 'searching' | 'chatting' | 'ended';

export interface ChatMessage {
  id: string;
  sender: 'me' | 'stranger' | 'system';
  text: string;
  timestamp: number;
  seen?: boolean;
}

export interface PartnerInfo {
  token: string;
  gender: GenderIdentity;
  region: RegionChoice;
  mismatchWarning: boolean;
  mode?: ChatMode;
  webrtcInitiator?: boolean;
  isVirtual?: boolean;
}

export type ReportReason =
  | 'wrong_gender'
  | 'harassment'
  | 'sexual_content'
  | 'spam_scam'
  | 'underage'
  | 'other';

export interface ServerStats {
  onlineCount: number;
  searchingCount: number;
}
