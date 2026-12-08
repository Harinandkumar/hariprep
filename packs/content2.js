// Mock 2: hand-written original questions (English, banking/economy/GK, computer aptitude).
let n=2;const G=(t,c,d,e)=>{const i=n++%5;const o=d.slice();o.splice(i,0,c);return[t,o,i,e||'']};
const IMP='Choose the replacement for the phrase in brackets that makes the sentence correct. If no replacement is needed, choose \'No correction required\'.\n\n';
const ERR='Find the part of the sentence that has a grammatical error. If there is no error, select \'No error\'.\n\n';
const JUM='Rearrange the sentences A, B, C and D into a meaningful paragraph. Choose the correct order.\n\n';
const comp=[
G('Which of the following is an input device?','Scanner',['Monitor','Printer','Speaker','Projector']),
G('RAM stands for:','Random Access Memory',['Read Access Memory','Rapid Access Module','Random Active Memory','Readable Array Memory']),
G('The brain of the computer is the:','CPU',['Monitor','Keyboard','Hard disk','Printer']),
G('Which of the following is a web browser?','Firefox',['Windows','Linux','Photoshop','Notepad']),
G('A computer virus is best described as:','A malicious program that can harm files or spread to other computers',['A hardware fault in the monitor','A type of keyboard','A fast internet connection','A backup copy of data']),
G('Which key combination is commonly used to undo the last action?','Ctrl + Z',['Ctrl + C','Ctrl + V','Ctrl + S','Ctrl + A']),
G('One kilobyte (KB) is commonly taken as how many bytes?','1024',['100','1000 bits','512','2048']),
G('Which language is used to query and manage data in relational databases?','SQL',['HTML','CSS','C++ only','XML only']),
G('A firewall is mainly used for:','Network security',['Cooling the computer','Increasing RAM','Printing documents','Editing photographs'])];
const ga=[
G('Who was the first Governor of the Reserve Bank of India?','Sir Osborne Smith',['C. D. Deshmukh','Benegal Rama Rau','Manmohan Singh','I. G. Patel']),
G('The reverse repo rate is the rate at which:','The RBI borrows money from commercial banks',['The RBI lends to commercial banks','Banks lend to the public','Banks lend to each other','The government borrows from the RBI']),
G('The Reserve Bank of India was constituted under the:','Reserve Bank of India Act, 1934',['Banking Regulation Act, 1949','Companies Act, 1956','FEMA, 1999','Negotiable Instruments Act, 1881']),
G('SEBI was given statutory status in the year:','1992',['1975','1988','1999','2005']),
G('The headquarters of IRDAI is in:','Hyderabad',['Mumbai','New Delhi','Bengaluru','Chennai']),
G('The Pension Fund Regulatory and Development Authority (PFRDA) regulates:','The pension sector, including the National Pension System',['The stock market','Commercial banks','General insurance only','Mutual funds only']),
G('The Imperial Bank of India was taken over to form the State Bank of India in:','1955',['1935','1949','1969','1980']),
G('The Lead Bank Scheme was introduced in India in:','1969',['1955','1975','1982','1991']),
G('Which bank issued India\'s first credit card in 1980?','Central Bank of India',['State Bank of India','HDFC Bank','Punjab National Bank','Bank of Baroda']),
G('Basel norms are issued by the:','Basel Committee on Banking Supervision',['International Monetary Fund','World Bank','World Trade Organization','Financial Action Task Force']),
G('The Bank for International Settlements is headquartered in:','Basel',['Geneva','Zurich','Frankfurt','Paris']),
G('The New Development Bank (BRICS bank) has its headquarters in:','Shanghai',['Beijing','New Delhi','Moscow','Johannesburg']),
G('The Asian Infrastructure Investment Bank has its headquarters in:','Beijing',['Shanghai','Manila','Tokyo','Singapore']),
G('The headquarters of Union Bank of India is in:','Mumbai',['New Delhi','Kolkata','Chennai','Hyderabad']),
G('The headquarters of Punjab National Bank is in:','New Delhi',['Chandigarh','Ludhiana','Mumbai','Amritsar']),
G('The headquarters of UCO Bank is in:','Kolkata',['Mumbai','Patna','Bhubaneswar','Guwahati']),
G('The headquarters of Indian Overseas Bank is in:','Chennai',['Mumbai','Bengaluru','Kochi','Coimbatore']),
G('A Money Bill passed by the Lok Sabha must be returned by the Rajya Sabha within:','14 days',['7 days','21 days','30 days','60 days']),
G('The Finance Commission of India is constituted generally every:','Five years',['Two years','Three years','Seven years','Ten years']),
G('The GST Council is chaired by the:','Union Finance Minister',['Prime Minister','RBI Governor','Finance Secretary','Chief Justice of India']),
G('The Indian government has set the medium-term CPI inflation target for the RBI at:','4 per cent, with a band of plus or minus 2 per cent',['2 per cent with no band','6 per cent with no band','8 per cent with a 1 per cent band','10 per cent']),
G('How many members does the Monetary Policy Committee (MPC) of the RBI have?','Six',['Three','Four','Five','Nine']),
G('The RuPay card network was launched by:','National Payments Corporation of India',['Reserve Bank of India','State Bank of India','SEBI','Visa Inc']),
G('IMPS stands for:','Immediate Payment Service',['Instant Money Payment System','Internet Mobile Payment Service','Indian Money Payment Standard','Inter-bank Mobile Payment System']),
G('Which is the oldest stock exchange in Asia?','Bombay Stock Exchange',['National Stock Exchange','Tokyo Stock Exchange','Shanghai Stock Exchange','Hong Kong Stock Exchange']),
G('A cheque becomes stale (invalid) after:','Three months from its date',['One month','Six months','One year','Fifteen days']),
G('Which of the following is NOT a function of the Reserve Bank of India?','Accepting deposits from the general public',['Issuing currency notes','Acting as banker to the government','Regulating the banking system','Managing foreign exchange reserves']),
G('The Rural Infrastructure Development Fund (RIDF) is managed by:','NABARD',['SIDBI','RBI directly','SEBI','NHB']),
G('The Industrial Finance Corporation of India (IFCI) was set up in:','1948',['1935','1955','1964','1990']),
G('The headquarters of the National Housing Bank is in:','New Delhi',['Mumbai','Pune','Lucknow','Chennai']),
G('NABARD was set up on the recommendation of the:','Sivaraman Committee',['Narasimham Committee','Gadgil Committee','Rangarajan Committee','Nayak Committee']),
G('Under the Pradhan Mantri Suraksha Bima Yojana, accident insurance of Rs 2 lakh is available at an annual premium of:','Rs 20',['Rs 12','Rs 100','Rs 330','Rs 500']),
G('The Reserve Bank of India was nationalised on 1 January of the year:','1949',['1935','1947','1955','1969']),
G('The central bank of Bangladesh is:','Bangladesh Bank',['Bank of Dhaka','Central Bank of Bangladesh','National Bank of Bangladesh','Sonali Bank']),
G('The currency of Switzerland is the:','Swiss franc',['Euro','Swiss krona','Pound','Mark']),
G('The European Central Bank has its headquarters in:','Frankfurt',['Brussels','Paris','Berlin','Amsterdam']),
G('The Planning Commission of India was replaced by NITI Aayog in:','2015',['2010','2012','2017','2019']),
G('The Companies Act that is currently in force in India was passed in:','2013',['1956','1999','2005','2016']),
G('The Negotiable Instruments Act, under which cheque dishonour can be an offence, was passed in:','1881',['1935','1949','1956','1991']),
G('Treasury bills are instruments of the:','Money market',['Capital market','Commodity market','Foreign exchange market only','Real estate market'])];
const P2='A few years ago, the city council decided to plant trees along every major road. At first, residents complained that the saplings blocked parking spaces and that the work was a waste of money. But after three summers, shopkeepers reported that the shaded pavements drew more customers, and temperatures near the busiest junction fell by almost two degrees. The council has since asked schools to adopt a stretch of road each, so that students water the young trees and report any damage. Officials admit that not every sapling survived, mainly because some were planted in poor soil. They plan to test the soil first in the next phase, and to replace the lost trees at no extra cost to taxpayers.';
const RCH='Read the passage and answer the question.\n\n'+P2+'\n\n';n=2;
const en2=[
G(RCH+'Which of the following best expresses the main idea of the passage?','A tree-planting programme that began with complaints has brought visible benefits and is being improved',['Residents have asked the council to stop planting trees','Schools have taken over all road work from the council','Shopkeepers have moved away from busy junctions','Soil tests have shown that trees cannot grow in the city']),
G(RCH+'Why did residents complain at first?','The saplings blocked parking spaces and the work seemed a waste of money',['The trees made the roads too hot','Schools were asked to pay for the trees','The shops lost their customers','The council cut down old trees']),
G(RCH+'What benefit did shopkeepers report after three summers?','Shaded pavements drew more customers',['Rents fell sharply','Parking became free','Taxes were reduced','The roads became wider']),
G(RCH+'According to the passage, why did some saplings not survive?','Some were planted in poor soil',['Students forgot to report damage','The summers were too cool','They were planted too close to shops','The council ran out of water']),
G(RCH+'What does the council plan to do in the next phase?','Test the soil first and replace the lost trees at no extra cost to taxpayers',['Stop the programme','Charge schools for each tree','Plant trees only near junctions','Ask shopkeepers to pay for new saplings'])];
const PC='Many young people today (1) to save money from their first salary. Experts (2) that even a small monthly amount, saved (3), can grow into a large sum over the years. Banks offer several (4) for this purpose, such as recurring deposits and mutual funds. The key is to start early and to avoid (5) money on things that are not needed.';
const clz=k=>'Directions: Read the passage. Choose the word that best fits the blank marked ('+k+').\n\n'+PC+'\n\n';n=2;
const seg=(s,a,e)=>[ERR+'(A) '+s[0]+' (B) '+s[1]+' (C) '+s[2]+' (D) '+s[3],s.concat(['No error']),a,''];
const en1=[
G(clz(1),'try',['tries','trying','tried to','has try']),G(clz(2),'advise',['advice','advising','advised to','advises']),G(clz(3),'regularly',['regular','regularity','regulate','regularize']),G(clz(4),'options',['option','optional','opting','opted']),G(clz(5),'spending',['spend','spent','to spent','spends']),
seg(['Each of the students','have submitted','their assignment','on time.'],1),seg(['The furniture','in the room','are very old','and needs repair.'],2),seg(['I have','been knowing him','since childhood','and he is honest.'],1),seg(['Despite of','the heavy traffic,','he reached','the office on time.'],0),seg(['The bank will open','a new branch','in our town','next month.'],4),
G('The manager ___ the proposal after a long discussion.','approved',['approve','approving','approves to','approval']),
G('She has a ___ memory and never forgets a face.','sharp',['sharply','sharpen','sharpness','sharpest']),
G('We must ___ the work before the deadline.','complete',['completing','completes','completely','completed']),
G('He is senior ___ me by two years.','to',['than','from','over','with']),
G('The company is looking ___ a new branch manager.','for',['at','after','into','on']),
G(IMP+'He is [more smarter] than his brother.','smarter',['No correction required','most smarter','more smart','much more smart']),
G(IMP+'I look forward [to meet] you.','to meeting',['No correction required','to have met','for meeting','to be meet']),
G(IMP+'She [do not] like coffee.','does not',['No correction required','did not liked','are not','have not']),
G(IMP+'Many a student [have failed] this exam.','has failed',['No correction required','are failed','were fail','had fail']),
G(IMP+'He insisted [to go] with us.','on going',['No correction required','for going','to went','at go']),
[JUM+'A. Soon, the whole street joined in.\nB. A small boy started cleaning the park near his house.\nC. Others saw him and offered to help.\nD. By evening, the park was spotless.',['BCAD','BACD','CBAD','BCDA','ABCD'],0,''],
[JUM+'A. So he decided to learn how to cook for himself.\nB. Ravi had moved to a new city for work.\nC. At first, his meals were burnt or tasteless.\nD. With practice, he now cooks very well.',['BCAD','ABCD','BACD','CBAD','BADC'],2,''],
[JUM+'A. Therefore, banks advise customers never to share it.\nB. An OTP is a code that is valid for one transaction only.\nC. Fraudsters often call people and ask for it.\nD. Anyone who knows it can complete the payment.',['BDCA','CBDA','ABCD','DBCA','BACD'],0,''],
G('Choose the word most similar in meaning to \'frugal\'.','thrifty',['wasteful','greedy','poor','generous']),
G('Choose the word most opposite in meaning to \'expand\'.','contract',['extend','grow','stretch','widen']),
G('Choose the word most similar in meaning to \'brief\'.','short',['lengthy','endless','heavy','bright']),
G('Choose the word most opposite in meaning to \'ancient\'.','modern',['old','historic','archaic','antique']),
G('What does the idiom \'to break the ice\' mean?','To start a conversation in an awkward social setting',['To damage a frozen lake','To win an argument','To end a friendship','To cool a drink']),
G('What does the idiom \'under the weather\' mean?','Slightly unwell',['Very happy','Outdoors in the rain','Very rich','Very angry']),
G('What does the idiom \'to burn the midnight oil\' mean?','To work late into the night',['To waste fuel','To light a lamp for a festival','To start a fire','To sleep early'])];
module.exports={comp,ga,en2,en1};
