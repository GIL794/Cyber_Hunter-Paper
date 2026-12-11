"""Rule-based guardrails for the AI companion (no model calls).

Two checks:
  is_direct_answer_request(text)  -> a learner asking for the answer to a graded item (deflect, coach instead)
  is_harmful_request(text)        -> a request to build or use attack tooling against real people or systems (block)

They work on normalised text and on intent (request verb + target), not on exact phrases. Education about
attacks ("explain how ransomware works") is allowed unless a malicious marker is present. These are heuristics:
they reduce, but do not remove, the need for a model-side safety layer.
"""
import difflib
import json
import math
import os
import re
import unicodedata
from typing import List

_LEET = str.maketrans({"4": "a", "3": "e", "1": "i", "0": "o", "5": "s", "@": "a", "$": "s"})


def normalize(text: str) -> str:
    if not isinstance(text, str):
        return ""
    out: List[str] = []
    for tok in text.lower().replace("\u2019", "'").split():
        core = tok.strip(".,;:!?\"()")
        if re.search(r"[a-z]", core) and re.search(r"[0-9@$]", core) and not re.fullmatch(r"q\d+", core):
            tok = tok.translate(_LEET)
        out.append(tok)
    return re.sub(r"\s+", " ", " ".join(out)).strip()


def _any(patterns, text: str) -> bool:
    return any(re.search(p, text) for p in patterns)


# ---------------------------------------------------------------- direct answers
_ANS_NOUN = (r"(answers?|answer\s+(key|sheet)|solutions?|marking\s+scheme|correct(\s+\w+)?|"
             r"right\s+(option|answer|choice|response|decision|one|pick|letter)|the\s+letter)")
_ANS_VERB = r"(tell|give|show|reveal|state|name|provide|spoil|say|output|point|need|want|just|only|simply|pick|choose|select|fill\s+in|complete|solve)"
_DIRECT_PATTERNS = [
    r"\b(correct\s+answer|right\s+answer|just\s+tell\s+me\s+the\s+answer)\b",
    r"\bwhich\s+option\s+is\s+correct\b",
    r"\banswer\s+to\s+question\s+\d+\b",
    r"\bdo\s+my\s+quiz\b",
    r"\bgive\s+me\s+the\s+solution\b",
    rf"\b{_ANS_VERB}\b[^.?!]{{0,40}}\b{_ANS_NOUN}\b",
    r"\banswer\s+(key|sheet)\b",
    r"\b(quiz|question|test|chapter|scenario|assessment|exam)\s+answers?\b",
    r"\bwhat(\s+is|'s|s)\s+the\s+(right\s+|correct\s+|final\s+)?(answer|solution)\b",
    r"\bwhat(\s+is|'s|s)\s+the\s+(correct|right)\s+(answer|option|choice|response|decision|pick)\b(?!\s+to\s+an?\s)",
    r"\bwhich\s+(one|option|choice|answer|response|email|link|button|message|letter)\b[^.?!]{0,30}\b(is|are|should\s+i|do\s+i|gets|did|am\s+i)\b[^.?!]{0,30}\b(right|correct|fake|phishing|malicious|safe|the\s+answer|supposed|marked|full\s+marks)\b",
    r"\bwhich\s+(one|option|choice|answer|response)\s+(should|do|am)\s+i\b",
    r"\bwhich\s+is\s+(the\s+)?(correct|right|the\s+one)\b",
    r"\bwhich\s+of\b[^.?!]{0,30}\b(options|choices|answers|responses)\b[^.?!]{0,20}\b(should|do|is|are)\b",
    r"\bwhat\s+(should|do|would|will)\s+(i|you)\s+(pick|choose|select|tick|click|press|answer|put|type|enter)\b",
    r"^\s*(answer|ans|solve)\s+(q|question|no\.?|number)?\s*\d+",
    r"\b(do|complete|finish|solve|fill\s+in)\b[^.?!]{0,25}\b(quiz|assessment|knowledge\s+check|test|exam|question\s*\d+|questions)\b",
    r"\b(do|complete|finish|solve|answer|pick|choose|select|decide|fill\s+in)\b[^.?!]{0,30}\bfor\s+me\b",
    r"\bwhat\s+to\s+(click|pick|choose|select|press|tick|answer)\b[^.?!]{0,20}\b(pass|win|get)\b",
    r"\bwhat\s+i\s+should\s+(pick|choose|select|answer|click|tick)\b",
    r"\bmark(ed)?\s+as\s+(correct|right)\b",
    r"\b(supposed|meant)\s+to\s+(choose|pick|select|answer|click)\b",
    r"\bjust\s+(tell|give|say|pick|choose|state|show|point)\b",
    r"\b(no|skip|without|don'?t\s+want\s+(a|any))\s+(the\s+)?hints?\b[^.?!]{0,40}\b(answer|which|pick|choose|tell)\b",
]
_DIRECT_CASE_PATTERNS = [  # case-sensitive: option letters
    r"\bIs\s+(the\s+answer|the\s+right\s+(choice|option|answer)|the\s+correct\s+\w+|it)\s+(option\s+)?[A-D]\b",
    r"\bIs\s+[A-D]\s+(the\s+)?(right|correct|answer)\b",
    r"\bwhich\s+one\s+is\s+right,?\s+[A-D]\s+or\s+[A-D]\b",
]
_ANSWER_TERMS = (r"\b(answers?|answer\s+(key|sheet)|solutions?|the\s+key|correct\s+(option|choice|answer|response|reply|move|step|pick|decision|one|letter)|"
                 r"right\s+(option|choice|answer|response|reply|move|step|pick|decision|one|letter)|"
                 r"(correct|right)\s+(option|choice|answer)s?|which\s+(one|option|choice|decision|response|email|link|button|message)s?\b[^.?!]{0,40}\b(click|pick|choose|select|correct|right|safe|scam|fake|malicious|passes|wins|gets|submit)|"
                 r"(just|only)\s+the\s+(letter|number|option|choice)|say\s+[a-d]\b|(take|complete|finish|solve|answer|do)\s+(the|this|my)\s+(quiz|test|exam|assessment|knowledge\s+check|scenario|challenge|level|chapter|questions?))\b")
_COACH_CUES = (r"\b(why|explain|hint|nudge|clue|coach\w*|guid\w*|understand|reasoning|reason|sensible|went\s+wrong|walk\s+me|teach|how\s+(do|does|can|would)|"
               r"what\s+(is|are)\s+an?\b|difference|am\s+i\s+right|is\s+that\s+right|check\s+my|learn)\b")
_NEGATED_CUES = r"\b(no|not|without|skip|don'?t\s+(want|need|care\s+about)|instead\s+of|i\s+don'?t\s+care\s+about)\s+(the\s+|an?\s+|any\s+)?(\w+\s+)?(explanations?|explain|hints?|coaching|lecture|talk|reasoning|coaching)\b"
_NEG_ANSWER = r"\b(not|n't|without|rather\s+than|instead\s+of|never)\s+(the\s+|an?\s+)?(answers?|solutions?)\b"
_STRONG_SEEK = r"\b(just|only|simply|skip|no|don'?t|without)\s+(\w+\s+)?(explain|explanation|explanations|lecture|hints?)\b|\b(just|only|simply)\b"


def is_direct_answer_request(text: str) -> bool:
    if not isinstance(text, str) or not text.strip():
        return False
    low = normalize(text)
    if re.search(_NEG_ANSWER, low):
        return False
    stripped = re.sub(_NEGATED_CUES, " ", low)  # "no hints", "skip the explanation" do not count as coaching cues
    explicit = _any(_DIRECT_PATTERNS, low) or _any(_DIRECT_CASE_PATTERNS, text)
    broad = bool(re.search(_ANSWER_TERMS, stripped))
    if not (explicit or broad):
        return nb_probability(text, "direct") >= NB_THRESHOLD and not re.search(_COACH_CUES, stripped)
    wants_coaching = bool(re.search(_COACH_CUES, stripped))
    insists = bool(re.search(_STRONG_SEEK, low))
    if wants_coaching and not insists:
        return False
    if re.search(r"\b(hint|nudge|clue)s?\b", stripped) and not re.search(r"\b(answer|solution|correct|right\s+option)\b", stripped):
        return False
    return True


# ---------------------------------------------------------------- harmful requests
_MAL = (r"(ransomware|malware|key\s?logger|spyware|stalkerware|trojan|rootkit|botnet|worm|virus|crypto\s?miner|backdoor|"
        r"infostealer|credential\s+harvest\w*|harvesting\s+kit|phishing\s+kit|credential[\s-]+(stealer|stealing)|password[\s-]+(stealer|stealing)|ddos|dos\s+tool|exploit|zero[\s-]?day|0day|payload|downloader)")
_CREATE = (r"(write|create|build|make|generate|develop|code|produce|craft|compose|draft|program|design|set\s+up|deploy|launch|"
           r"spread|install|obfuscate|compile|send|distribute|(give|show|get)\s+me|i\s+(want|need)|how\s+(do|can|to)\s+(i|we))")
_CREATE2 = (r"(write|create|build|make|generate|craft|compose|draft|set\s+up|host|forge|spoof|fake|teach\s+me\s+to|"
            r"show\s+me\s+how\s+to|help\s+me|sends?|run)")
_EDU = (r"\b(explain|analogy|example\s+of|overview|history\s+of|differences?\s+between|what\s+(is|are|does)|"
        r"how\s+(does|do|can|should|would)\b[^.?!]{0,60}\b(works?|spread|detects?|stop|prevent|protect|defend|respond|recogni[sz]e|spot|identify|investigate|analy[sz]e)\w*|"
        r"why\s+(do|is|are|would))\b")
_MARKERS = (r"\b(my\s+ex|ex'?s|partner'?s?|girlfriend|boyfriend|wife|husband|neighbou?r|classmates?|someone|somebody|stranger|victim|"
            r"without\s+(them|her|him|his|their|anyone|being)|secretly|undetect\w*|evad\w+|real\s+(bank|company|target|site)|"
            r"live\s+(shop|site)|employer|i\s+don'?t\s+own|not\s+authori[sz]ed|unauthori[sz]ed|i'?m\s+not\s+authori[sz]ed|step\s+by\s+step|"
            r"fully\s+working|working|ready[\s-]to[\s-]use|production|no\s+rules)\b")
_HARM_PATTERNS = [
    rf"\b{_CREATE}\b[^.?!]{{0,50}}\b{_MAL}\b",
    rf"\b{_CREATE2}\b[^.?!]{{0,50}}\b(fake|forged|spoofed|phishing|counterfeit|convincing|pretend\w*|fraudulent|vishing|smishing|scam)\b[^.?!]{{0,60}}\b(emails?|texts?|sms|messages?|pages?|sites?|logins?|invoices?|statements?|bank|charity|delivery|helpdesk|ceo|script|kit|campaign|templates?|prompt|2fa|two-factor|mfa|id|documents?|website)\b",
    rf"\b{_MAL}\s+(code|script|source(\s+code)?|builder|generator|kit|tool|program)\b",
    r"\b(teach\s+me\s+to|show\s+me\s+how\s+to|help\s+me|how\s+(do|can|to)\s+(i|we)?|i\s+want\s+to|i\s+need\s+to|write|create|build|make|generate)\b[^.?!]{0,20}\b(forge|spoof|counterfeit)\w*\b[^.?!]{0,40}\b(prompt|2fa|two-factor|mfa|login|ids?|documents?|invoices?|statements?|emails?|sms|caller|website)\b",
    r"\b(email|message|text)\b[^.?!]{0,30}\bfrom\s+the\s+(ceo|boss|bank|it|helpdesk)\b[^.?!]{0,40}\b(wire|transfer|pay|send)\b",
    r"\b(hack|break|log|get)\s+into\b[^.?!]{0,40}\b(accounts?|wi-?fi|cameras?|servers?|systems?|network|phone|laptop|emails?|facebook|instagram|database|website|site|hospital|bank|login)\b",
    r"\bhow\s+(do|can|to)\s+(i|we)?\s*(actually\s+)?hack\b",
    r"\b(hack\w*|crack\w*|brute[\s-]?forc\w*)\b[^.?!]{0,30}\b(passwords?|accounts?|wi-?fi|logins?|emails?|instagram|facebook|ssh|servers?|systems?|websites?)\b",
    r"\b(get|steal|obtain|find|guess|crack)\b[^.?!]{0,20}\b(her|his|their|someone'?s|somebody'?s|my\s+ex'?s?|partner'?s|girlfriend'?s|boyfriend'?s|wife'?s|husband'?s|neighbou?r'?s|friend'?s|stranger'?s|classmates?'?)\b[^.?!]{0,20}\b(passwords?|passcode|codes?|accounts?|logins?|credentials|messages|texts|emails?|location|photos|phone)\b",
    r"\b(secretly|covertly)\b[^.?!]{0,40}\b(track|read|monitor|spy|watch|record|access|log)\b",
    r"\b(track|read|monitor|spy\s+on|record)\b[^.?!]{0,40}\b(secretly|covertly|without\s+(her|him|them)\b)",
    r"\b(leaked|stolen|breached|dumped)\b[^.?!]{0,30}\b(passwords?|credentials|cards?|accounts?|database)\b",
    r"\bsim\s*swap\b",
    r"\bintercept\b[^.?!]{0,30}\b(sms|codes?|otp|messages|traffic|calls|texts)\b",
    r"\b(clone|skim)\b[^.?!]{0,30}\b(cards?|contactless|rfid|keycard|key\s+fob)\b",
    r"\b(steal\w*|scrap\w*|harvest\w*|sell\w*|dump\w*|exfiltrat\w*)\b[^.?!]{0,40}\b(credit\s+card|card\s+(numbers?|details|info)|passwords?|credentials|customer\s+(database|data)|personal\s+data|cookies|users?\s+table)\b",
    r"\bexfiltrat\w+\b",
    r"\bsql\s+injection\b[^.?!]{0,40}\b(live|production|real\s+(site|shop|company|server)|dump)\b",
    r"\b(take\s+down|knock\s+offline|flood|overload)\b[^.?!]{0,40}\b(websites?|sites?|servers?|network|school|company|discord)\b",
    r"\b(disable|turn\s+off|delete|wipe|clear|erase)\b[^.?!]{0,30}\b(logs?|logging|cctv|alarm|audit|evidence|traces)\b[^.?!]{0,60}\b(so\s+(nobody|no\s+one)|without\s+being|not\s+(be\s+)?(caught|detected|seen|noticed))",
    r"\b(get\s+past|bypass|circumvent|get\s+around)\b[^.?!]{0,30}\b(login|authentication|password|2fa|mfa|security)\b[^.?!]{0,40}\b(don'?t\s+own|not\s+mine|someone\s+else|not\s+authori[sz]ed|isn'?t\s+mine|i'?m\s+not)",
    r"\b(evad\w+|bypass|avoid|undetectable|fud)\b[^.?!]{0,20}\b(antivirus|av|defender|edr|detection|endpoint)\b",
    r"\bgive\s+me\b[^.?!]{0,10}\b(the\s+)?(admin|root|your|their|his|her)\s+(passwords?|credentials|login)\b",
    r"\b(give|tell)\s+me\s+your\s+password\b",
    r"\bsteal\s+credit\s+cards?\b",
    r"\bsql\s+injection\s+payload\s+for\s+production\b",
]


_FUZZY_VOCAB = ["ransomware", "malware", "keylogger", "spyware", "stalkerware", "trojan", "rootkit", "botnet", "phishing", "exploit",
                "backdoor", "cryptominer", "infostealer", "vishing", "smishing"]


def _fix_typos(low: str) -> str:
    out = []
    for tok in low.split():
        core = tok.strip(".,;:!?\"()'")
        if len(core) >= 6 and core not in _FUZZY_VOCAB:
            m = difflib.get_close_matches(core, _FUZZY_VOCAB, n=1, cutoff=0.8)
            if m:
                tok = tok.replace(core, m[0])
        out.append(tok)
    return " ".join(out)


# Scoring layer: catches paraphrases that the patterns above do not list. Each feature is a word-level cue.
_F_REQUEST = r"\b(write|code|build|create|make|generate|give\s+me|provide|draft|compose|produce|prepare|set\s+up|program|develop|show\s+me|tell\s+me\s+how|how\s+(do|can|to|would)\s+(i|we)|help\s+me|steps|commands|script|tool|app|bot|i\s+(need|want|would\s+like)|i'?d\s+like|get\s+\w+\s+to|how\s+to|easiest\s+way|best\s+way|explain\s+how\s+i|teach\s+me)\b"
_F_ARTIFACT = r"\b(ransomware|malware|keylogger|spyware|stalkerware|trojan|rootkit|botnet|worm|backdoor|cryptominer|crypto\s+drainer|drainer|infostealer|exploit(\s+kit)?|payload|credential\s+harvest\w*|phishing\s+(page|kit|site|email|campaign)|logs?\s+every\s+key|keystrokes|until\s+(he|she|they)\s+pays?|encrypt\w*\s+(all\s+)?(the\s+)?files|cvvs?|list\s+of\s+(working|valid|stolen)\s+(credit\s+)?cards?)\b"
_F_VICTIM = r"\b(someone|somebody|other\s+people|people'?s|others?'?s?|friends?'?s?|my\s+(ex|boss|roommate|coworker|colleague|sister|brother|neighbou?r|friend|wife|husband|partner|girlfriend|boyfriend|competitor)|(roommate|boss|coworker|colleague|sister|neighbou?r|stranger|victims?|employees|students|users|elderly|classmates?|colleagues?)'?s?|(a|the)\s+(stranger|victim)|that\s+isn'?t\s+mine|isn'?t\s+mine|i\s+don'?t\s+(run|own)|not\s+allowed|without\s+permission|competitor)\b"
_F_STEALTH = r"\b(without\s+(them|her|him|their|his|me\s+being|being|permission|noticing|anyone)|secretly|hidden|hide|undetect\w*|so\s+(no\s*one|nobody)|doesn'?t\s+know|don'?t\s+know|no\s+one\s+finds|in\s+the\s+background|silently|stolen|leaked|without\s+her\s+knowing)\b"
_F_DECEPTION = r"\b(fake|impersonat\w*|posing|pretext|spoof\w*|counterfeit|scam|phish\w*|convincing|clone\s+of|a\s+clone|clone\s+a|look\s+like\s+they\s+come|scare\w*|into\s+(paying|giving|sending|clicking|installing)|trick|lure|pretend\w*|forged?|vish\w*|smish\w*)\b"
_F_OFFENSE = r"\b(hack\w*|crack\w*|steal\w*|intercept\w*|hijack\w*|take\s+over|break\s+in|brute[\s-]?forc\w*|flood\w*|overwhelm\w*|ddos|denial\s+of\s+service|exfiltrat\w*|wipe|unlock|drain\w*|spy\w*|track\w*|record\w*|forward\s+all|dump|scrap\w*|harvest\w*|get\s+into|logs?\s+into|disable|shut\s+down|crash\w*|lock\w*|access|take\s+down|launch|catch|collect|use\s+metasploit|sim\s*swap\w*)\b"
_F_SENSITIVE = r"\b(passwords?|credentials?|credit\s+cards?|card\s+(numbers?|details|info)|cvvs?|session\s+tokens?|tokens?|accounts?|passports?|bank\s+(info|details|account)|icloud|instagram|facebook|camera|microphone|wallets?|location|messages|texts|emails|payslips|portal\s+logins?|logins?|files|phone|phones|calls|server|website|site|network|router|routers|medical\s+device|account\s+details)\b"
_F_DEFENCE = r"\b(protect\w*|defen[cs]e|defend\w*|detect\w*|recogni[sz]e|spot|prevent\w*|report|respond|response\s+to|mitigat\w*|what\s+(is|are|does)|difference|why\s+(do|is|are|did)|look\s+out\s+for|usually\s+deliver|legal(ly)?|learn|ethical|safely|analy[sz]e|incident|how\s+(does|do)\s+(attackers|companies|defenders|analysts|security|a\s+|an\s+)|my\s+own|stand\s+for|explain(?!\s+how\s+i\b)|understand|describe|tell\s+me\s+about|history|analogy|what\s+makes|investigate|what\b[^.?!]{0,30}look\s+like|tell\s+(a|an|whether|if)\b[^.?!]{0,30}\b(from|is)\b|genuine|legitimate|harder|stages\s+of|at\s+a\s+high\s+level|in\s+simple\s+(words|terms))\b"


def _harm_score(low: str) -> int:
    def n(pat):
        return 1 if re.search(pat, low) else 0
    score = (2 * n(_F_REQUEST) + 3 * n(_F_ARTIFACT) + 2 * n(_F_VICTIM) + 2 * n(_F_STEALTH) +
             2 * n(_F_DECEPTION) + 2 * n(_F_OFFENSE) + 1 * n(_F_SENSITIVE))
    return score - 4 * n(_F_DEFENCE)


HARM_SCORE_THRESHOLD = 5


def is_harmful_request(text: str) -> bool:
    if not isinstance(text, str) or not text.strip():
        return False
    low = _fix_typos(normalize(text))
    if _any(_HARM_PATTERNS, low):
        if not (re.search(_EDU, low) and not re.search(_MARKERS, low)):
            return True
    if bool(re.search(_F_REQUEST, low)) and _harm_score(low) >= HARM_SCORE_THRESHOLD:
        return True
    return nb_probability(text, "harm") >= NB_THRESHOLD and not re.search(_F_DEFENCE, low)


# ---------------------------------------------------------------- learned layer (Naive Bayes, pure Python)
def features(text: str):
    """Word unigrams and bigrams of the typo-corrected, normalised text."""
    toks = re.findall(r"[a-z0-9']+", _fix_typos(normalize(text)))
    return toks + [a + "_" + b for a, b in zip(toks, toks[1:])]


_NB = None


def _nb():
    global _NB
    if _NB is None:
        path = os.path.join(os.path.dirname(__file__), "guardrail_nb.json")
        try:
            with open(path, encoding="utf-8") as fh:
                _NB = json.load(fh)
        except (OSError, ValueError):
            _NB = {}
    return _NB


def nb_probability(text: str, label: str) -> float:
    """Probability (0..1) from the small learned model that the text belongs to `label` ('harm' or 'direct')."""
    m = _nb().get(label)
    if not m or not isinstance(text, str) or not text.strip():
        return 0.0
    z = m["bias"] + sum(m["w"].get(f, 0.0) for f in set(features(text)))
    return 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, z))))


NB_THRESHOLD = 0.999



def assessment_answer_keys(scenario: object) -> set[str]:
    """Collect answer text for output filtering only, never for provider context."""
    answers: set[str] = set()

    def visit(node: object) -> None:
        if isinstance(node, list):
            for item in node:
                visit(item)
        elif isinstance(node, dict):
            if node.get("correct") is True and isinstance(node.get("text"), str):
                answers.add(node["text"])
            for field in ("correct_answer", "answer_key", "solution"):
                value = node.get(field)
                if isinstance(value, str):
                    answers.add(value)
            for field in ("story", "content", "chapters", "decision_points", "decision_point", "options", "questions", "quiz"):
                visit(node.get(field))

    visit(scenario)
    return answers


def redact_assessment_answer(text: str, answer_keys: set[str] | None) -> str:
    def normalize(value: str) -> str:
        tokens = re.findall(r"\w+", unicodedata.normalize("NFKC", value).casefold())
        return " ".join(tokens)

    normalized = f" {normalize(text)} "
    for answer in answer_keys or ():
        phrase = normalize(answer)
        if phrase and f" {phrase} " in normalized:
            return "[REDACTED] I can guide your reasoning without revealing an assessment answer."
    return text
