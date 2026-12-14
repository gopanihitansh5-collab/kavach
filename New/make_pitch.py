import sys
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Frame, PageTemplate, Paragraph,
                                Spacer, Table, TableStyle, FrameBreak)

out = sys.argv[1]
pdfmetrics.registerFont(TTFont("UI", "C:/Windows/Fonts/segoeui.ttf"))
pdfmetrics.registerFont(TTFont("UIB", "C:/Windows/Fonts/segoeuib.ttf"))
pdfmetrics.registerFont(TTFont("UII", "C:/Windows/Fonts/segoeuii.ttf"))
from reportlab.lib.fonts import addMapping
addMapping("UI", 0, 0, "UI"); addMapping("UI", 1, 0, "UIB"); addMapping("UI", 0, 1, "UII"); addMapping("UI", 1, 1, "UIB")

NAVY = colors.HexColor("#0B2A4A"); BLUE = colors.HexColor("#00B9F1"); GREY = colors.HexColor("#5A6570")
W, PH = A4
M = 11 * mm
GAP = 6 * mm
HEADER_H = 27 * mm
colw = (W - 2 * M - GAP) / 2

body = ParagraphStyle("b", fontName="UI", fontSize=8.7, leading=11.4, textColor=colors.HexColor("#1B1F23"), spaceAfter=2.2)
bul = ParagraphStyle("u", parent=body, leftIndent=7, bulletIndent=0, spaceAfter=1.4)
h = ParagraphStyle("h", fontName="UIB", fontSize=10.4, leading=12.6, textColor=NAVY, spaceBefore=7, spaceAfter=2.5)

def H(t): return Paragraph(t, h)
def P(t): return Paragraph(t, body)
def B(t): return Paragraph(t, bul, bulletText="•")

def header(c, doc):
    c.saveState()
    c.setFillColor(NAVY); c.rect(0, PH - HEADER_H, W, HEADER_H, fill=1, stroke=0)
    c.setFillColor(BLUE); c.rect(0, PH - HEADER_H - 1.4 * mm, W, 1.4 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white); c.setFont("UIB", 19)
    c.drawString(M, PH - 12 * mm, "Kavach")
    c.setFont("UI", 10.5)
    c.drawString(M + 27 * mm, PH - 12 * mm, "AI that checks risky payments before the money leaves")
    c.setFont("UI", 8.2); c.setFillColor(colors.HexColor("#CFE3F5"))
    c.drawString(M, PH - 19 * mm, "Paytm Build for India AI Hackathon – Mumbai  ·  Theme: Cross-Cutting Plays → Trust as a product feature")
    c.drawString(M, PH - 23.5 * mm, "Team Kavach (solo): Hitansh Gopani, AI/ML Engineer  ·  hitansh.is-a.dev")
    c.setFillColor(GREY); c.setFont("UI", 6.3)
    c.drawString(M, 6 * mm, "(est.) = team estimate. Fraud data: RBI/NPCI figures as reported in press; RBI Discussion Paper 'Exploring safeguards in digital payments to curb frauds' (Apr 2026); Paytm Q2 FY27 earnings.")
    c.restoreState()

top = PH - HEADER_H - 4 * mm
fh = top - 10 * mm
frames = [Frame(M, 10 * mm, colw, fh, id="L", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0),
          Frame(M + colw + GAP, 10 * mm, colw, fh, id="R", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)]
doc = BaseDocTemplate(out, pagesize=A4, leftMargin=M, rightMargin=M, topMargin=M, bottomMargin=M,
                      title="Kavach – Paytm Build for India AI Hackathon", author="Hitansh Gopani")
doc.addPageTemplates([PageTemplate(id="p", frames=frames, onPage=header)])

s = []
s += [H("1. Team and Theme"),
      P("<b>Team Kavach</b> (solo): Hitansh Gopani, AI/ML engineer: voice agents (Pipecat, LangGraph), LLM guardrails and evaluation, explainable risk scoring. "
        "<b>Theme:</b> Cross-Cutting Plays → Trust as a product feature.")]
s += [H("2. Customer and Problem"),
      P("<b>Who:</b> UPI users most exposed to scams: seniors, first-time digital users in Tier 2–4 towns, and anyone paying under pressure from a fake “police officer”, “courier” or “bank official” on a call."),
      P("<b>How they cope today:</b> warning screens nobody reads, calling family after the money is gone, and complaints to 1930 or the bank that rarely recover anything."),
      P("<b>What is broken:</b>"),
      B("Scams like “digital arrest” get the victim to approve the payment, so PIN and OTP checks do not stop them."),
      B("About ₹805 cr of UPI fraud across 10.6 lakh cases was reported up to Nov FY26, and roughly half of victims never report."),
      B("RBI’s Apr 2026 discussion paper proposes a blanket <b>1-hour hold on transfers above ₹10,000</b>, which would slow every honest user to catch a few scams.")]
s += [H("3. The Idea"),
      P("Kavach scores every payment for scam risk <b>before</b> it is sent. Low-risk payments (95%+) go through with no friction. "
        "Risky ones get a <b>short voice check in the user’s language</b> (“Is someone on the phone asking you to pay right now?”). "
        "From the answers, Kavach releases the payment, holds it, or alerts a trusted contact the user chose in advance."),
      P("<b>AI is the product. Without it, nothing is left:</b>"),
      B("<b>Risk model:</b> payee and mule-account signals, how unusual the amount is, and consented context (on a call, screen-share app open)."),
      B("<b>Voice agent</b> that holds the check as a conversation in Indian languages."),
      B("<b>Explainable scoring</b> of the conversation, as log-odds with a stated reason for each factor."),
      B("<b>Guardrail on every agent reply:</b> the agent can never say “this payment is safe” unless the score supports it. Every decision is logged for audit.")]
s += [H("4. Market and Capture")]
t = Table([
    [Paragraph("<b>Target<br/>segment</b>", ParagraphStyle("lb2", parent=body, textColor=NAVY)), Paragraph("High-risk users (seniors, first-time, Tier 2–4) within Paytm’s <b>8.5 cr monthly transacting users</b> (Q2 FY27)", body)],
    ["Addressable", Paragraph("₹800 cr+ of reported UPI fraud a year (about 2× counting unreported cases). The bigger value is retention, as 30 cr+ UPI users choose which app to trust", body)],
    [Paragraph("<b>Capture<br/>12–24 mo</b>", ParagraphStyle("lb", parent=body, textColor=NAVY)), Paragraph("<b>1 cr protected users</b> (~12% of MTU, opt-in) (est.)", body)],
    ["B2B", Paragraph("Licence to 3–5 PSP/issuing banks for RBI friction compliance at ₹2–5 per protected account a year, via Paytm’s enterprise AI business (est.)", body)],
], colWidths=[22 * mm, colw - 22 * mm])
t.setStyle(TableStyle([("FONT", (0, 0), (0, -1), "UIB", 8.4), ("TEXTCOLOR", (0, 0), (0, -1), NAVY),
                       ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LINEBELOW", (0, 0), (-1, -2), 0.3, colors.HexColor("#D5DDE5")),
                       ("TOPPADDING", (0, 0), (-1, -1), 1.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
                       ("LEFTPADDING", (0, 0), (-1, -1), 0), ("BACKGROUND", (0, 0), (-1, -1), colors.white)]))
s += [t, FrameBreak()]

s += [H("5. Why Paytm"),
      B("<b>Data at scale:</b> Paytm sees payee and mule-account signals across a very large UPI and merchant base, which smaller apps cannot match."),
      B("<b>Brand moment:</b> after the Payments Bank episode and ahead of the wallet relaunch, being “the app that stops scams” is the trust story Paytm needs."),
      B("<b>Strategy fit:</b> an AI-first company, agent-led interfaces, and selling AI to enterprises. Paytm uses it first and then sells it."),
      B("<b>Distribution:</b> Paytm already reaches the people at risk, in their own languages, through its app and merchant network.")]
s += [H("6. Regulatory and Partner Route"),
      B("<b>No change to UPI.</b> Kavach runs inside the Paytm app before the payment starts, as a third-party UPI app working through its existing partner PSP banks. A bank-side version is offered to PSP and issuing banks."),
      B("<b>RBI fit:</b> follows the Apr 2026 safeguards discussion paper (reconfirming suspicious payments, trusted-person alerts) and the authentication rules in force since 1 Apr 2026."),
      B("<b>DPDP Act:</b> explicit opt-in for call and screen-share signals, consent to record the voice check, only the data needed, on-device processing where possible, and consent that can be withdrawn at any time."),
      B("<b>Open questions:</b> if RBI makes a blanket hold mandatory, Kavach runs during the hold. iOS limits call-state signals, so v1 is Android first. Sharing risk signals needs the PSP bank to agree.")]
s += [H("7. First Pilot (45 days)"),
      B("<b>Cohort:</b> 50,000 opt-in users (seniors and first-time users), compared with a matched control group of 50,000."),
      B("<b>Kill metric:</b> confirmed fraud loss per 10,000 users. <b>Target: at least 40% lower than control.</b>"),
      B("<b>Guardrails:</b> under 1.5% of genuine payments abandoned after the check, and the voice check finishes in under 30 seconds."),
      B("<b>Stop rule:</b> fraud falls by less than 20%, or abandonment rises above 3%.")]
s += [H("8. What We Need"),
      B("<b>People:</b> AI engineer (me), 1 Paytm PM, 1 person from fraud/risk, part-time compliance and legal review."),
      B("<b>Data:</b> anonymised transactions labelled fraud or genuine, mule and payee risk flags, and past complaints, under a data-sharing agreement."),
      B("<b>Partners:</b> 1 PSP bank for the pilot, and an Indian-language speech provider (e.g. Bhashini or Sarvam)."),
      B("<b>Budget:</b> about ₹15–20 lakh for the pilot: voice minutes, LLM inference, cloud and user research (est.).")]
s += [Spacer(1, 4)]
box = Table([[Paragraph("<b>Prototype:</b> a working payment flow with live risk scoring, a Hindi voice check, "
                        "the guardrail blocking unsafe agent replies in real time, and an audit dashboard. "
                        "It is evaluated on ~300 synthetic scam and genuine scenarios (detection rate, false alarms, latency).", body)]],
            colWidths=[colw])
box.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#E8F7FD")),
                         ("LINEBEFORE", (0, 0), (0, -1), 2, BLUE), ("LEFTPADDING", (0, 0), (-1, -1), 5),
                         ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
s += [box]

doc.build(s)
from pypdf import PdfReader
print("pages:", len(PdfReader(out).pages))
