export interface QuizOption {
  id: string;
  text: string;
  correct: boolean;
}

export interface QuizQuestion {
  q: string;
  options: QuizOption[];
}

export const POST_QUIZ_QUESTIONS: Record<string, QuizQuestion[]> = {
  phishing: [
    { q: 'What is a common sign of a phishing email?', options: [{ id: 'a', text: 'Misspelled sender domain', correct: true }, { id: 'b', text: 'No links', correct: false }, { id: 'c', text: 'From your boss', correct: false }] },
    { q: 'Best action if you suspect phishing?', options: [{ id: 'a', text: 'Report to IT', correct: true }, { id: 'b', text: 'Reply to sender', correct: false }, { id: 'c', text: 'Delete and ignore', correct: false }] },
    { q: 'Phishing emails often use:', options: [{ id: 'a', text: 'Urgency and threats', correct: true }, { id: 'b', text: 'No subject', correct: false }, { id: 'c', text: 'Personal greetings', correct: false }] },
  ],
  passwords: [
    { q: 'What makes a password strong?', options: [{ id: 'a', text: 'Long and complex', correct: true }, { id: 'b', text: 'Your birthday', correct: false }, { id: 'c', text: 'Short and simple', correct: false }] },
    { q: 'What is MFA?', options: [{ id: 'a', text: 'Multi-factor authentication', correct: true }, { id: 'b', text: 'Many failed attempts', correct: false }, { id: 'c', text: 'Manual file access', correct: false }] },
    { q: 'Password managers help by:', options: [{ id: 'a', text: 'Storing strong passwords', correct: true }, { id: 'b', text: 'Writing passwords on paper', correct: false }, { id: 'c', text: 'Sharing passwords', correct: false }] },
  ],
  social_engineering: [
    { q: 'A vishing attack is:', options: [{ id: 'a', text: 'Phone-based social engineering', correct: true }, { id: 'b', text: 'Malware', correct: false }, { id: 'c', text: 'Physical theft', correct: false }] },
    { q: 'Best response to pretexting:', options: [{ id: 'a', text: 'Verify and report', correct: true }, { id: 'b', text: 'Comply quickly', correct: false }, { id: 'c', text: 'Ignore', correct: false }] },
    { q: 'Sensitive info requests should be:', options: [{ id: 'a', text: 'Refused and reported', correct: true }, { id: 'b', text: 'Provided if urgent', correct: false }, { id: 'c', text: 'Shared with colleagues', correct: false }] },
  ],
  privacy: [
    { q: 'GDPR requires:', options: [{ id: 'a', text: 'Data minimisation', correct: true }, { id: 'b', text: 'Unlimited data retention', correct: false }, { id: 'c', text: 'No documentation', correct: false }] },
    { q: 'Best way to handle data requests:', options: [{ id: 'a', text: 'Verify identity', correct: true }, { id: 'b', text: 'Send all data', correct: false }, { id: 'c', text: 'Ignore', correct: false }] },
    { q: 'Transparency in data use is:', options: [{ id: 'a', text: 'Required', correct: true }, { id: 'b', text: 'Optional', correct: false }, { id: 'c', text: 'Discouraged', correct: false }] },
  ],
  network_security: [
    { q: 'A firewall is used to:', options: [{ id: 'a', text: 'Block unauthorized access', correct: true }, { id: 'b', text: 'Speed up internet', correct: false }, { id: 'c', text: 'Store passwords', correct: false }] },
    { q: 'Packet analysis helps to:', options: [{ id: 'a', text: 'Detect threats', correct: true }, { id: 'b', text: 'Increase bandwidth', correct: false }, { id: 'c', text: 'Encrypt emails', correct: false }] },
    { q: 'After an incident, you should:', options: [{ id: 'a', text: 'Update policies', correct: true }, { id: 'b', text: 'Delete logs', correct: false }, { id: 'c', text: 'Ignore review', correct: false }] },
  ],
};
