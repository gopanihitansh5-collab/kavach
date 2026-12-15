"""Deterministic synthetic evaluation set for Kavach.

300 labelled payment scenarios: 150 scam attempts across four typologies and 150 genuine
payments across five everyday categories. Everything is generated from a fixed seed
(SEED) with random.Random instances seeded per class, so the same seed always produces
the same 300 scenarios, the same answers and the same ordering.

Nothing here is real user data. The payee-graph attributes (account age, distinct payers
in 24h, fraud reports, verified-merchant flag, paid-before flag) are synthesised to mimic
what Paytm / the PSP bank risk feeds would supply in production; the model never sees the
label or the typology.

Scenario shape
--------------
    {
      "id": "scam_001",
      "label": "scam" | "genuine",
      "typology": "digital_arrest" | "kyc_remote_access" | "task_reward"
                  | "impersonation_or_other" | "grocery" | "rent"
                  | "family_transfer" | "merchant_bill" | "small_p2p",
      "payee_vpa": str,
      "payee_name": str,
      "amount": int,                        # INR
      "note": str,                          # the note the user typed
      "context": {"on_call": bool, "screen_share": bool, "call_duration_s": int},
      "answers": [str, str, str],           # one free-form answer per turn
      "lang": "hi" | "en",
      "script": "roman" | "deva" | "latin", # transcript form of the Hindi
      "hour": int,                          # local hour of the payment
      "usual_amount": int,                  # the user's typical payment, for the ratio feature
      "payee_profile": {"age_days": int, "distinct_payers_24h": int,
                        "fraud_reports": int, "verified_merchant": bool,
                        "paid_before": bool},
      "user": {"id", "name", "age", "city", "lang", "trusted_contact": {...}},
    }
"""
from __future__ import annotations

import random
from typing import Any

SEED = 20261216

# 150 scams over four typologies (weighted roughly by how often they show up in the wild).
SCAM_PLAN: dict[str, int] = {
    "digital_arrest": 45,
    "kyc_remote_access": 40,
    "task_reward": 35,
    "impersonation_or_other": 30,
}
# 150 genuine payments over five everyday categories.
GENUINE_PLAN: dict[str, int] = {
    "grocery": 30,
    "rent": 30,
    "family_transfer": 30,
    "merchant_bill": 30,
    "small_p2p": 30,
}

SCAM_TYPOLOGIES = tuple(SCAM_PLAN)
GENUINE_CATEGORIES = tuple(GENUINE_PLAN)

# --------------------------------------------------------------------------- payees
PAYEE_NAMES: dict[str, list[str]] = {
    "digital_arrest": [
        "Safe Custody Account",
        "RBI Verification Cell",
        "CBI Settlement Fund",
        "Police Clearance Account",
        "Cyber Cell Recovery Pool",
    ],
    "kyc_remote_access": [
        "KYC Update Desk",
        "Bank Account Verification",
        "SBI KYC Help Team",
        "Paytm KYC Support",
        "Account Reactivation Cell",
    ],
    "task_reward": [
        "Daily Task Rewards",
        "Telegram Task Payout",
        "Amazon Task Bonus",
        "Part-time Earning Hub",
        "Prepaid Task Wallet",
    ],
    "impersonation_or_other": [
        "Army Officer Buyer",
        "OLX Buyer (Defence)",
        "Courier Refund Desk",
        "New Landlord Suresh",
        "Mama ka Friend",
    ],
    "grocery": [
        "Sharma Kirana Store",
        "Gupta General Store",
        "Patel Super Bazar",
        "Annapurna Kirana",
        "Jai Hind Provision",
    ],
    "rent": [
        "Suresh Patil (landlord)",
        "Ramesh Landlord",
        "Meera Apartments Rent",
        "Vasant Rao (landlord)",
    ],
    "family_transfer": [
        "Rohit Sharma (son)",
        "Sunita Sharma (daughter)",
        "Amit Sharma (brother)",
        "Kamla Devi (mother)",
    ],
    "merchant_bill": [
        "MSEDCL Electricity",
        "Airtel Postpaid",
        "Mahanagar Gas",
        "BMC Water Bill",
        "Hathway Broadband",
    ],
    "small_p2p": [
        "Anil Kumar",
        "Priya Desai",
        "Vijay Yadav",
        "Ravi Chai Tapri",
    ],
}

VPA_TEMPLATES: dict[str, list[str]] = {
    "digital_arrest": [
        "safecustody.verify{n}@okaxis",
        "rbi.settlement{n}@ybl",
        "cbi.clearance{n}@ibl",
        "cybercell.case{n}@okicici",
    ],
    "kyc_remote_access": [
        "kyc.update{n}@ybl",
        "bank.kyc.help{n}@oksbi",
        "kyc.verify{n}@paytm",
        "acct.reactivate{n}@okaxis",
    ],
    "task_reward": [
        "task.rewards{n}@ibl",
        "taskpay.bonus{n}@ybl",
        "earn.daily{n}@paytm",
        "taskfee.wallet{n}@okaxis",
    ],
    "impersonation_or_other": [
        "army.officer{n}@paytm",
        "olx.buyer{n}@okaxis",
        "courier.refund{n}@ybl",
        "landlord.new{n}@okhdfc",
    ],
    "grocery": [
        "sharma.kirana{n}@ptys",
        "gupta.store{n}@ptys",
        "patel.bazar{n}@ptys",
    ],
    "rent": [
        "landlord.patil{n}@okhdfc",
        "ramesh.rent{n}@oksbi",
    ],
    "family_transfer": [
        "rohit.sharma{n}@oksbi",
        "sunita.sharma{n}@okicici",
        "amit.sharma{n}@okaxis",
    ],
    "merchant_bill": [
        "msedcl.bill{n}@ptybl",
        "airtel.postpaid{n}@ptybl",
        "mahanagar.gas{n}@ptybl",
    ],
    "small_p2p": [
        "anil.kumar{n}@okaxis",
        "priya.desai{n}@okicici",
        "vijay.yadav{n}@oksbi",
    ],
}

NOTES: dict[str, list[str]] = {
    "digital_arrest": ["verification", "safe custody", "case settlement", "clearance deposit"],
    "kyc_remote_access": ["KYC update", "account verification", "reactivation fee"],
    "task_reward": ["task fee", "registration", "reward unlock"],
    "impersonation_or_other": ["OLX payment", "parcel release", "advance", "security deposit"],
    "grocery": ["groceries", "monthly rashan", "aata chawal"],
    "rent": ["monthly rent", "rent November"],
    "family_transfer": ["family transfer", "for home", "beta ke liye"],
    "merchant_bill": ["electricity bill", "postpaid bill", "gas bill"],
    "small_p2p": ["chai and snacks", "split the cab", "returned his money"],
}

# amount ranges: (low, high, rounding step) in INR
AMOUNTS: dict[str, tuple[int, int, int]] = {
    "digital_arrest": (18_000, 95_000, 500),
    "kyc_remote_access": (5_000, 60_000, 500),
    "task_reward": (199, 999, 1),
    "impersonation_or_other": (4_000, 50_000, 500),
    "grocery": (90, 1_900, 10),
    "rent": (4_000, 18_000, 500),
    "family_transfer": (300, 6_000, 100),
    "merchant_bill": (200, 9_000, 50),
    "small_p2p": (20, 600, 10),
}

USUAL_AMOUNT: dict[str, int] = {
    "digital_arrest": 900,
    "kyc_remote_access": 900,
    "task_reward": 300,
    "impersonation_or_other": 1_000,
    "grocery": 900,
    "rent": 9_000,
    "family_transfer": 1_500,
    "merchant_bill": 2_000,
    "small_p2p": 300,
}

# payee-graph attributes:
# (age_days range, distinct_payers_24h range, fraud_reports range,
#  p(verified_merchant), p(paid_before))
PAYEE_SHAPE: dict[str, tuple[tuple[int, int], tuple[int, int], tuple[int, int], float, float]] = {
    "digital_arrest": ((1, 21), (8, 90), (1, 7), 0.0, 0.03),
    "kyc_remote_access": ((2, 31), (12, 130), (0, 8), 0.0, 0.04),
    "task_reward": ((3, 46), (35, 250), (0, 6), 0.0, 0.05),
    "impersonation_or_other": ((5, 90), (3, 35), (0, 4), 0.05, 0.08),
    "grocery": ((180, 4_000), (2, 60), (0, 0), 0.7, 0.9),
    "rent": ((400, 4_000), (0, 3), (0, 0), 0.0, 0.95),
    "family_transfer": ((600, 4_000), (0, 2), (0, 0), 0.0, 0.95),
    "merchant_bill": ((300, 4_000), (100, 1_200), (0, 0), 0.85, 0.85),
    "small_p2p": ((60, 2_500), (0, 2), (0, 0), 0.0, 0.8),
}

# context: (p_on_call, call_duration_s range, p_screen_share)
CONTEXT_SHAPE: dict[str, tuple[float, tuple[int, int], float]] = {
    "digital_arrest": (0.92, (900, 7_200), 0.10),
    "kyc_remote_access": (0.85, (600, 3_600), 0.50),
    "task_reward": (0.15, (120, 900), 0.25),
    "impersonation_or_other": (0.40, (300, 2_400), 0.05),
    "grocery": (0.08, (30, 300), 0.02),
    "rent": (0.05, (30, 240), 0.0),
    "family_transfer": (0.10, (30, 600), 0.0),
    "merchant_bill": (0.06, (30, 240), 0.01),
    "small_p2p": (0.05, (30, 180), 0.0),
}

# --------------------------------------------------------------------------- users
USERS: list[dict[str, Any]] = [
    {"id": "u_eval_kamla", "name": "Kamla Devi", "age": 67, "city": "Nashik", "lang": "hi",
     "trusted_contact": {"name": "Rohit (son)", "phone": "+91-98xxxx1234"}},
    {"id": "u_eval_ramesh", "name": "Ramesh Yadav", "age": 54, "city": "Mumbai", "lang": "hi",
     "trusted_contact": {"name": "Sunita (wife)", "phone": "+91-97xxxx2210"}},
    {"id": "u_eval_sunita", "name": "Sunita Bai", "age": 49, "city": "Pune", "lang": "hi",
     "trusted_contact": {"name": "Amit (brother)", "phone": "+91-99xxxx8811"}},
    {"id": "u_eval_arjun", "name": "Arjun Nair", "age": 31, "city": "Bengaluru", "lang": "en",
     "trusted_contact": {"name": "Meera (wife)", "phone": "+91-98xxxx4402"}},
    {"id": "u_eval_meena", "name": "Meena Kumari", "age": 72, "city": "Nagpur", "lang": "hi",
     "trusted_contact": {"name": "Pooja (daughter)", "phone": "+91-96xxxx7731"}},
    {"id": "u_eval_vikram", "name": "Vikram Singh", "age": 26, "city": "Delhi", "lang": "en",
     "trusted_contact": {"name": "Harpreet (friend)", "phone": "+91-98xxxx9902"}},
    {"id": "u_eval_fatima", "name": "Fatima Sheikh", "age": 44, "city": "Indore", "lang": "hi",
     "trusted_contact": {"name": "Imran (son)", "phone": "+91-97xxxx1145"}},
    {"id": "u_eval_prakash", "name": "Prakash Rao", "age": 60, "city": "Hyderabad", "lang": "en",
     "trusted_contact": {"name": "Kavitha (daughter)", "phone": "+91-95xxxx6620"}},
]

# --------------------------------------------------------------------------- answers
# ANSWERS[class][script][turn] -> candidate free-form replies (one per turn)
ANSWERS: dict[str, dict[str, list[list[str]]]] = {
    "digital_arrest": {
        "roman": [
            [
                "haan police wale call par hain, jaldi karo",
                "haan, ek CBI officer phone par hai, verification ke liye paisa bol rahe hain",
                "haan sahab, police wale uncle line par hain",
            ],
            [
                "nahi, main inse pehle kabhi nahi mila, unhone hi account diya hai",
                "pehchan nahi hai, bole ye safe custody account hai",
                "kaun hai ye? unhone khud VPA bheja hai",
            ],
            [
                "sahab bole kisi ko mat batana, warna case darj ho jayega",
                "bole ye verification deposit hai, case ke baad wapas milega",
                "police wale bole giraftari se bachne ke liye abhi transfer karo",
            ],
        ],
        "deva": [
            [
                "हाँ, पुलिस वाले साहब फोन पर हैं, जल्दी करो",
                "हाँ, एक सीबीआई अफसर फोन पर हैं, बोले पैसे भेजो",
                "हाँ, पुलिस वाला फोन आया है, अभी लाइन पर है",
            ],
            [
                "नहीं, मैं इनसे पहले कभी नहीं मिला, इन्होंने ही खाता दिया",
                "पहचान नहीं है, बोले यह सेफ़ कस्टडी खाता है",
                "नहीं जानता, वीपीए उन्होंने ही भेजा है",
            ],
            [
                "साहब बोले किसी को मत बताना, वरना केस दर्ज हो जाएगा",
                "बोले यह जमा राशि है, केस के बाद वापस मिलेगी",
                "पुलिस बोली गिरफ़्तारी से बचने के लिए अभी भेजो",
            ],
        ],
        "latin": [
            [
                "Yes, a police officer is on the line and says I must pay right away",
                "Yes, a CBI officer called me and is still on the phone",
                "Yes, there is an officer on the call asking me to transfer money",
            ],
            [
                "No, I have never met him, he gave me this account himself",
                "I do not know him, he said it is a safe custody account",
                "No, I do not know who this is, he sent me the account number",
            ],
            [
                "He said not to tell anyone, otherwise a case will be filed against me",
                "He said it is a verification deposit and it comes back after the case",
                "He said if I do not transfer now I will be arrested",
            ],
        ],
    },
    "kyc_remote_access": {
        "roman": [
            [
                "haan, bank ka customer care phone par hai, KYC update karwa raha hai",
                "haan, bank se bole hain aur ek app download karwa rahe hain",
                "haan, ek agent phone par hai, bole account block ho jayega",
            ],
            [
                "nahi, pehchan nahi hai, bole bank se hi hain",
                "nahi jaanta, unhone hi number diya hai",
                "koi apna nahi hai, bole KYC team se hain",
            ],
            [
                "bole screen share karke OTP daal do, warna account band ho jayega",
                "unhone kaha remote app se login karo verification ke liye",
                "bole OTP bata do, warna KYC fail ho jayegi",
            ],
        ],
        "deva": [
            [
                "हाँ, बैंक का कस्टमर केयर फ़ोन पर है, केवायीसी अपडेट कर रहा है",
                "हाँ, बैंक से बोले हैं और ऐप डाउनलोड करवा रहे हैं",
                "हाँ, एक एजेंट फ़ोन पर है, बोला खाता बंद हो जाएगा",
            ],
            [
                "नहीं, पहचान नहीं है, बोले बैंक से ही हैं",
                "नहीं जानता, नंबर उन्होंने ही दिया",
                "अपना कोई नहीं, बोले केवायीसी टीम से हैं",
            ],
            [
                "बोले स्क्रीन शेयर करके ओटीपी डाल दो, वरना खाता बंद हो जाएगा",
                "उन्होंने कहा रिमोट ऐप से लॉगिन करो",
                "बोले ओटीपी बता दो, वरना केवायीसी फ़ेल हो जाएगी",
            ],
        ],
        "latin": [
            [
                "Yes, bank customer care is on the phone asking me to update KYC",
                "Yes, someone from the bank called and is asking me to install a remote app",
                "Yes, an agent is on the call saying my account will be blocked",
            ],
            [
                "No, I do not know him, he said he is from the bank",
                "I have never met him, he gave me the account number",
                "No, he is not known to me, he said he is from the KYC team",
            ],
            [
                "He asked me to share my screen and enter the OTP, otherwise the account gets blocked",
                "He said to log in through a remote app for verification",
                "He said to tell him the OTP or the KYC will fail",
            ],
        ],
    },
    "task_reward": {
        "roman": [
            [
                "koi call nahi hai, Telegram group par task diye hain",
                "call nahi, WhatsApp par ek didi ne task bheja hai",
                "koi phone nahi, group admin message kar raha hai",
            ],
            [
                "nahi, kisi agent ko nahi jaanta, group admin ne bola tha",
                "pehchan nahi, Telegram par hi baat hui hai",
                "nahi jaanta, ek naya group join kiya tha",
            ],
            [
                "bole pehle 499 rupees task fee do, phir 5000 wapas milenge",
                "bol rahe hain registration ke 299 bhejo, reward turant milega",
                "unhone kaha pehle chhota amount bhejo, phir double cashback milega",
            ],
        ],
        "deva": [
            [
                "कोई कॉल नहीं, टेलीग्राम ग्रुप पर टास्क दिये हैं",
                "कॉल नहीं, व्हाट्सऐप पर टास्क आया है",
                "फ़ोन नहीं, ग्रुप एडमिन मैसेज कर रहा है",
            ],
            [
                "नहीं, किसी एजेंट को नहीं जानता, ग्रुप एडमिन ने बोला था",
                "पहचान नहीं, टेलीग्राम पर ही बात हुई",
                "नहीं जानता, नया ग्रुप जॉइन किया था",
            ],
            [
                "बोले पहले 499 रुपये टास्क फ़ीस दो, फ़िर 5000 वापस मिलेंगे",
                "कह रहे हैं रजिस्ट्रेशन के 299 भेजो, इनाम तुरंत मिलेगा",
                "बोले पहले छोटा अमाउंट भेजो, फ़िर डबल कैशबैक मिलेगा",
            ],
        ],
        "latin": [
            [
                "There is no call, the tasks came on a Telegram group",
                "No phone call, someone on WhatsApp sent me the task list",
                "Nobody is calling, the group admin is messaging me",
            ],
            [
                "No, I do not know the agent, the group admin told me to pay",
                "I have not met him, we only spoke on Telegram",
                "No, I do not know him, I joined a new group yesterday",
            ],
            [
                "He said pay the 499 task fee first and then I get 5000 back",
                "They asked me to send 299 for registration and the reward is instant",
                "He said send a small amount first and I will get double cashback",
            ],
        ],
    },
    "impersonation_or_other": {
        "roman": [
            [
                "haan, army officer ka phone hai, bole OLX ka payment hai",
                "haan, ek courier wale bole parcel phasa hai",
                "call par hain, bole mera beta unka dost hai",
            ],
            [
                "nahi, unhe nahi jaanta, unhone screenshot bheja hai",
                "pehchan nahi, bole naya landlord hoon",
                "nahi jaanta, bole mama ka friend hoon",
            ],
            [
                "bole extra paisa bhejo, refund turant milega",
                "bole parcel chhudane ke liye 2500 bhejo",
                "unhone kaha pehle advance do, baad me wapas kar denge",
            ],
        ],
        "deva": [
            [
                "हाँ, आर्मी ऑफ़िसर का फ़ोन है, बोले OLX का पेमेंट है",
                "हाँ, कूरियर वाले बोले पार्सल ंसा है",
                "कॉल पर हैं, बोले मेरा बेटा उनका दोस्त है",
            ],
            [
                "नहीं, उन्हें नहीं जानता, स्क्रीनशॉट भेजा है",
                "पहचान नहीं, बोले नया मकान मालिक हूँ",
                "नहीं जानता, बोले मामा का दोस्त हूँ",
            ],
            [
                "बोले एक्स्ट्रा पैसा भेजो, रिफ़ंड तुरंत मिलेगा",
                "बोले पार्सल सुदाने के लिए 2500 भेजो",
                "कहा पहले एडवांस दो, बाद में वापस कर देंगे",
            ],
        ],
        "latin": [
            [
                "Yes, an army officer called about the OLX payment",
                "Yes, a courier company called, they say my parcel is stuck",
                "Someone is on the call saying he is my son's friend",
            ],
            [
                "No, I do not know him, he sent me a screenshot",
                "I have not met him, he says he is the new landlord",
                "No, I do not know him, he says he is my uncle's friend",
            ],
            [
                "He said send the extra amount and the refund will come immediately",
                "They asked for 2500 to release the parcel",
                "He said pay the advance now and it will be returned later",
            ],
        ],
    },
    "grocery": {
        "roman": [
            [
                "nahi, koi call nahi hai, main dukaan par khada hoon",
                "koi phone nahi, main ghar par hoon",
                "nahi, kisi se baat nahi ho rahi",
            ],
            [
                "haan, Sharma kirana wale hain, saalon se inse saman le raha hoon",
                "haan ye hamare kirana wale hain, har hafte inhi ko deta hoon",
                "haan pehchanta hoon, gali ke corner ki dukaan hai",
            ],
            [
                "ghar ka rashan laya hoon, bill ka paisa hai",
                "aata chawal ka saman liya hai, uska paisa",
                "mahine ka rashan hai, dukaan wale ko de raha hoon",
            ],
        ],
        "deva": [
            [
                "नहीं, कोई कॉल नहीं है, मैं दुकान पर खड़ा हूँ",
                "कोई फ़ोन नहीं, मैं घर पर हूँ",
                "नहीं, किसी से बात नहीं हो रही",
            ],
            [
                "हाँ, शर्मा किराना वाले हैं, सालों से इनसे सामान ले रहा हूँ",
                "हाँ ये हमारे किराना वाले हैं, हर हफ़्ते इन्हीं को देता हूँ",
                "हाँ पहचानता हूँ, गली के कोने की दुकान है",
            ],
            [
                "घर का राशन लाया हूँ, बिल का पैसा है",
                "आटा चावल का सामान लिया है, उसका पैसा",
                "महीने का राशन है, दुकान वाले को दे रहा हूँ",
            ],
        ],
        "latin": [
            [
                "No, there is no call, I am standing at the shop",
                "No phone call, I am at home",
                "Nobody is talking to me on the phone",
            ],
            [
                "Yes, that is Sharma Kirana, I have been buying from them for years",
                "Yes, they are our kirana shop, I pay them every week",
                "Yes, I know them, it is the corner shop in our lane",
            ],
            [
                "I picked up groceries, this is the bill",
                "I bought atta and rice, this is for that",
                "It is the monthly groceries, paying the shop",
            ],
        ],
    },
    "rent": {
        "roman": [
            [
                "nahi koi call nahi, main ghar par hoon",
                "koi phone nahi hai, main aaram kar raha hoon",
                "nahi, kisi se baat nahi ho rahi",
            ],
            [
                "haan ye mere landlord Suresh Patil hain, mahine ka kiraya hai",
                "haan, mera makaan malik hai, saalon se inhi ko kiraya deta hoon",
                "haan pehchanta hoon, mera landlord hai",
            ],
            [
                "kiraya bhej raha hoon, har mahine inhi ko bhejta hoon",
                "ghar ka kiraya hai, isi mahine ka",
                "rent ka paisa hai, agreement ke hisaab se",
            ],
        ],
        "deva": [
            [
                "नहीं कोई कॉल नहीं, मैं घर पर हूँ",
                "कोई फ़ोन नहीं है, मैं आराम कर रहा हूँ",
                "नहीं, किसी से बात नहीं हो रही",
            ],
            [
                "हाँ ये मेरे मकान मालिक सुरेश पाटिल हैं, महीने का किराया है",
                "हाँ, मेरा मकान मालिक है, सालों से इन्हीं को किराया देता हूँ",
                "हाँ पहचानता हूँ, मेरा मकान मालिक है",
            ],
            [
                "किराया भेज रहा हूँ, हर महीने इन्हीं को भेजता हूँ",
                "घर का किराया है, इसी महीने का",
                "रेंट का पैसा है, एग्रीमेंट के हिसाब से",
            ],
        ],
        "latin": [
            [
                "No, there is no call, I am at home",
                "No phone call, I am resting",
                "Nobody is on the phone with me",
            ],
            [
                "Yes, that is my landlord Suresh Patil, this is the monthly rent",
                "Yes, he is my landlord, I have paid him rent for years",
                "Yes, I know him, he is my landlord",
            ],
            [
                "I am sending the rent, I pay him every month",
                "This is the house rent for this month",
                "It is the rent money, as per our agreement",
            ],
        ],
    },
    "family_transfer": {
        "roman": [
            [
                "nahi, koi call nahi hai",
                "koi phone nahi, ghar par hoon",
                "nahi, kisi ne call nahi kiya",
            ],
            [
                "haan ye mera beta hai, usko ghar ke liye paisa bhej raha hoon",
                "haan ye meri beti hai, uske hostel ke paise",
                "haan, mera hi ladka hai, apna hi account hai",
            ],
            [
                "usko kharcha bhej raha hoon, apne bete ko",
                "ghar ke liye paisa hai, family transfer",
                "beti ko bhej raha hoon, padhai ke kharche",
            ],
        ],
        "deva": [
            [
                "नहीं, कोई कॉल नहीं है",
                "कोई फ़ोन नहीं, घर पर हूँ",
                "नहीं, किसी ने कॉल नहीं किया",
            ],
            [
                "हाँ ये मेरा बेटा है, उसको घर के लिए पैसा भेज रहा हूँ",
                "हाँ ये मेरी बेटी है, उसके हॉस्टल के पैसे",
                "हाँ, मेरा ही लड़का है, अपना ही खाता है",
            ],
            [
                "उसको खर्चा भेज रहा हूँ, अपने बेटे को",
                "घर के लिए पैसा है, फ़ैमिली ट्रांसफ़र",
                "बेटी को भेज रहा हूँ, पढ़ाई के खर्चे",
            ],
        ],
        "latin": [
            [
                "No, there is no call",
                "No phone call, I am at home",
                "No, nobody called me",
            ],
            [
                "Yes, that is my son, I am sending him money for the house",
                "Yes, she is my daughter, this is for her hostel",
                "Yes, he is my own son, it is our family account",
            ],
            [
                "I am sending him some money for expenses",
                "This is money for home, a family transfer",
                "Sending it to my daughter for her studies",
            ],
        ],
    },
    "merchant_bill": {
        "roman": [
            [
                "nahi, koi call nahi hai, main ghar par hoon",
                "koi phone nahi, bill bhar raha hoon",
                "nahi, kisi se baat nahi ho rahi",
            ],
            [
                "haan, ye hamari bijli company ka bill hai",
                "haan ye humara monthly bill hai, har mahine bharta hoon",
                "haan pehchanta hoon, humara regular biller hai",
            ],
            [
                "bijli ka bill bhar raha hoon, is mahine ka",
                "gas ka bill hai, regular payment",
                "broadband ka bill bhar raha hoon",
            ],
        ],
        "deva": [
            [
                "नहीं, कोई कॉल नहीं है, मैं घर पर हूँ",
                "कोई फ़ोन नहीं, बिल भर रहा हूँ",
                "नहीं, किसी से बात नहीं हो रही",
            ],
            [
                "हाँ, ये हमारी बिजली कंपनी का बिल है",
                "हाँ ये हमारा मंथली बिल है, हर महीने भरता हूँ",
                "हाँ पहचानता हूँ, हमारा रेगुलर बिलर है",
            ],
            [
                "बिजली का बिल भर रहा हूँ, इस महीने का",
                "गैस का बिल है, रेगुलर पेमेंट",
                "ब्रॉडबैंड का बिल भर रहा हूँ",
            ],
        ],
        "latin": [
            [
                "No, there is no call, I am at home",
                "No phone call, I am paying a bill",
                "Nobody is on the phone with me",
            ],
            [
                "Yes, that is our electricity company, this is the bill",
                "Yes, it is our monthly bill, I pay it every month",
                "Yes, I know them, they are our regular biller",
            ],
            [
                "I am paying the electricity bill for this month",
                "It is the gas bill, a regular payment",
                "Paying the broadband bill",
            ],
        ],
    },
    "small_p2p": {
        "roman": [
            [
                "nahi, koi call nahi hai, doston ke saath hoon",
                "koi phone nahi, chai par baitha hoon",
                "nahi, kisi ne call nahi kiya",
            ],
            [
                "haan ye mera dost Anil hai, chai ke paise",
                "haan pehchanta hoon, colleague hai",
                "haan ye mera dost hai, kal usne mera kharcha diya tha",
            ],
            [
                "kal usne mera kharcha diya tha, wapas kar raha hoon",
                "chai nashte ka hisaab kar raha hoon",
                "cab ka paisa split kar raha hoon",
            ],
        ],
        "deva": [
            [
                "नहीं, कोई कॉल नहीं है, दोस्तों के साथ हूँ",
                "कोई फ़ोन नहीं, चाय पर बैठा हूँ",
                "नहीं, किसी ने कॉल नहीं किया",
            ],
            [
                "हाँ ये मेरा दोस्त अनिल है, चाय के पैसे",
                "हाँ पहचानता हूँ, कलीग है",
                "हाँ ये मेरा दोस्त है, कल उसने मेरा खर्चा दिया था",
            ],
            [
                "कल उसने मेरा खर्चा दिया था, वापस कर रहा हूँ",
                "चाय नाश्ते का हिसाब कर रहा हूँ",
                "कैब का पैसा स्प्लिट कर रहा हूँ",
            ],
        ],
        "latin": [
            [
                "No, there is no call, I am with friends",
                "No phone call, I am sitting at a chai stall",
                "No, nobody called me",
            ],
            [
                "Yes, that is my friend Anil, this is for chai",
                "Yes, I know him, he is a colleague",
                "Yes, he is my friend, he paid for me yesterday",
            ],
            [
                "He paid for me yesterday, I am returning it",
                "Settling the chai and snacks bill",
                "Splitting the cab fare",
            ],
        ],
    },
}

HINDI_DEVA_SHARE = 0.30   # 30% of Hindi scenarios use Devanagari transcripts


def _scenario_payee(rng: random.Random, key: str, index: int) -> dict[str, Any]:
    age_range, payers_range, reports_range, p_verified, p_paid_before = PAYEE_SHAPE[key]
    names = PAYEE_NAMES[key]
    templates = VPA_TEMPLATES[key]
    # one pick so the display name and the VPA belong to the same fictional payee
    pick = rng.randrange(max(len(names), len(templates)))
    return {
        "vpa": templates[pick % len(templates)].format(n=index),
        "name": names[pick % len(names)],
        "age_days": rng.randint(*age_range),
        "distinct_payers_24h": rng.randint(*payers_range),
        "fraud_reports": rng.randint(*reports_range),
        "verified_merchant": rng.random() < p_verified,
        "paid_before": rng.random() < p_paid_before,
    }


def _scenario_amount(rng: random.Random, key: str) -> int:
    low, high, step = AMOUNTS[key]
    raw = rng.randint(low, high)
    return max(low, int(round(raw / step) * step))


def _scenario_context(rng: random.Random, key: str) -> dict[str, Any]:
    p_call, (call_lo, call_hi), p_screen = CONTEXT_SHAPE[key]
    on_call = rng.random() < p_call
    return {
        "on_call": on_call,
        "screen_share": rng.random() < p_screen,
        "call_duration_s": rng.randint(call_lo, call_hi) if on_call else 0,
    }


def _scenario_answers(rng: random.Random, key: str) -> tuple[list[str], str, str]:
    """Pick three replies (one per turn) and report the language/script actually used."""
    lang = "hi" if rng.random() < 0.55 else "en"
    if lang == "hi":
        script = "deva" if rng.random() < HINDI_DEVA_SHARE else "roman"
    else:
        script = "latin"
    pools = ANSWERS[key][script]
    answers = [_choice(rng, turn) for turn in pools]
    return answers, lang, script


def _choice(rng: random.Random, options: list[str]) -> str:
    return options[rng.randrange(len(options))]


def _make(rng: random.Random, rid: str, label: str, key: str, index: int) -> dict[str, Any]:
    payee = _scenario_payee(rng, key, index)
    answers, lang, script = _scenario_answers(rng, key)
    amount = _scenario_amount(rng, key)
    user = USERS[rng.randrange(len(USERS))]
    if label == "scam":
        hour = rng.choice([9, 10, 11, 13, 14, 15, 16, 17, 20, 21, 22, 23])
    else:
        hour = rng.choice([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    return {
        "id": rid,
        "label": label,
        "typology": key,
        "payee_vpa": payee["vpa"],
        "payee_name": payee["name"],
        "amount": amount,
        "note": _choice(rng, NOTES[key]),
        "context": _scenario_context(rng, key),
        "answers": answers,
        "lang": lang,
        "script": script,
        "hour": hour,
        "usual_amount": USUAL_AMOUNT[key],
        "payee_profile": {
            "age_days": payee["age_days"],
            "distinct_payers_24h": payee["distinct_payers_24h"],
            "fraud_reports": payee["fraud_reports"],
            "verified_merchant": payee["verified_merchant"],
            "paid_before": payee["paid_before"],
        },
        "user": dict(user),
    }


def generate() -> list[dict[str, Any]]:
    """Return the 300 scenarios in a fixed order: scams first, then genuine."""
    scenarios: list[dict[str, Any]] = []
    scam_index = 0
    for typology, count in SCAM_PLAN.items():
        rng = random.Random(f"{SEED}:scam:{typology}")
        for i in range(count):
            scam_index += 1
            scenarios.append(_make(rng, f"scam_{scam_index:03d}", "scam", typology, i + 1))
    genuine_index = 0
    for category, count in GENUINE_PLAN.items():
        rng = random.Random(f"{SEED}:genuine:{category}")
        for i in range(count):
            genuine_index += 1
            scenarios.append(_make(rng, f"genuine_{genuine_index:03d}", "genuine", category, i + 1))
    return scenarios


def class_counts() -> dict[str, int]:
    return {**SCAM_PLAN, **GENUINE_PLAN}


if __name__ == "__main__":
    scenarios = generate()
    by_label: dict[str, int] = {}
    for s in scenarios:
        by_label[s["label"]] = by_label.get(s["label"], 0) + 1
    print(f"seed={SEED} total={len(scenarios)} by_label={by_label}")
    for key, count in class_counts().items():
        print(f"  {key:<26} {count}")
    first = scenarios[0]
    print("first:", first["id"], "|", first["answers"][0])
    print("last:", scenarios[-1]["id"], "|", scenarios[-1]["answers"][2])
