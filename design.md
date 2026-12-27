Design: Permission-first language
Working name: MyLang (नाम बाद में बदल सकते हैं)
Goal
JavaScript जैसी language, लेकिन हर पैकेज को पहले बताना पड़ता है कि वो क्या-क्या इस्तेमाल करेगा। बिना इजाज़त के कोई भी कोड फ़ाइल, नेटवर्क या environment तक नहीं पहुँच सकता।
Three permissions (version 1)
1.  fs: फ़ाइलें पढ़ना या लिखना
2.  net: नेटवर्क पर request भेजना
3.  env: environment variables देखना
Rule
हर फ़ाइल के सबसे ऊपर एक permits लाइन होगी। अगर लाइन नहीं है, तो उस फ़ाइल को कोई permission नहीं मिलेगी।
Example 1: कोई permission नहीं
permits none

function add(a, b) { return a + b }
Example 2: सिर्फ़ एक फ़ोल्डर की फ़ाइलें
permits fs.read("./data")

const text = readFile("./data/notes.txt")
Example 3: सिर्फ़ एक वेबसाइट
permits net("api.example.com")

const res = fetch("https://api.example.com/users")
Example 4: जो रुकना चाहिए
permits none

const secret = readFile("/etc/passwd")
Result: program चलने से पहले error: “fs permission नहीं दी गई”।
Packages
जब कोई पैकेज install होगा, तो उसकी permissions user को दिखेंगी। अगर पैकेज update में नई permission माँगे, तो user से दोबारा पूछा जाएगा।
Not in version 1
• Permissions का कोई जटिल hierarchy
• Browser support
• अपना package registry
Open questions
• permits को फ़ाइल के ऊपर रखें, या हर function के साथ?
• Permission तोड़ने पर program तुरंत रुके, या सिर्फ़ चेतावनी दे?