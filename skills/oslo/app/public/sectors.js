// Sector templates: what the welcome offers and what each choice sets up. One file, served to the app at
// GET /api/sectors and public/sectors.js, so the welcome, the pages and the agent all read the same words and rules.
//   person/people  what a record is called (guest, member, contact, wallet…)
//   track          which first event Oslo watches (orders, bookings, signups, leads, wallets, other)
//   stages         the starting pipeline; the agent changes it later in oslo.config.yaml
//   groups         names and thresholds for the built-in customer groups
//   money          what spending is called in reports
//   signals        activity from elsewhere worth watching (Explore); an agent-built connector sends each in
// Groups are rules over your own data, never guesses: see customerGroups() in lib/workspace-views.mjs.

const G = (o = {}) => ({
  regularMin: 3, regularDays: 90, atRiskDays: 60, newDays: 30,
  names: { new: 'New this month', regulars: 'Regulars', big: 'Big spenders', atrisk: 'At risk', never: 'Never bought', talking: 'In conversation' },
  ...o, names: { new: 'New this month', regulars: 'Regulars', big: 'Big spenders', atrisk: 'At risk', never: 'Never bought', talking: 'In conversation', ...(o.names || {}) }
});

export const SECTORS = [
  { id: 'finance', name: 'Finance & fintech', examples: 'Bank, advisor, fintech, insurance, lending',
    kinds: [['advisor', 'Financial advisor'], ['fintech', 'Fintech app'], ['insurance', 'Insurance'], ['lending', 'Lending'], ['bank', 'Bank or credit union'], ['accounting', 'Accounting firm']],
    person: 'contact', people: 'Contacts', track: 'signups', moment: 'Account opened',
    stages: ['lead', 'meeting_booked', 'proposal', 'onboarding', 'active', 'dormant', 'excluded'],
    groups: G({ regularDays: 180, atRiskDays: 120, names: { regulars: 'Active contacts', big: 'Top accounts', atrisk: 'Dormant accounts', never: 'Not onboarded yet' } }),
    money: 'Revenue', signals: [['funding', 'Funding rounds', 'Companies near you that just raised'], ['hiring', 'Hiring posts', 'Businesses growing their team'], ['filings', 'New filings', 'Company registrations and filings']], ideal: 'Small business owners near us who just raised or hired' },
  { id: 'hospitality', name: 'Hospitality & food', examples: 'Café, restaurant, hotel, bar, events',
    kinds: [['cafe', 'Café or coffee shop'], ['restaurant', 'Restaurant'], ['bar', 'Bar'], ['hotel', 'Hotel or stay'], ['events', 'Events or venue'], ['catering', 'Catering']],
    person: 'guest', people: 'Guests', track: 'orders', moment: 'First visit or order',
    stages: ['lead', 'tried_us', 'regular', 'lapsed', 'excluded'],
    groups: G({ regularMin: 4, regularDays: 60, atRiskDays: 45, names: { new: 'First-time guests', atrisk: 'Lapsed guests', never: 'Not visited yet' } }),
    money: 'Sales', signals: [['reviews', 'New reviews', 'Reviews of you and places nearby'], ['openings', 'Nearby openings', 'New offices and venues around you'], ['events', 'Local events', 'Events that bring people your way']], ideal: 'Offices within walking distance that order for meetings' },
  { id: 'retail', name: 'Retail & e-commerce', examples: 'Shop, online store, brand, marketplace',
    kinds: [['shop', 'Shop'], ['online', 'Online store'], ['brand', 'Brand'], ['marketplace', 'Marketplace seller'], ['wholesale', 'Wholesale']],
    person: 'customer', people: 'Customers', track: 'orders', moment: 'First order',
    stages: ['lead', 'first_order', 'repeat', 'vip', 'lapsed', 'excluded'],
    groups: G({ regularMin: 2, regularDays: 120, atRiskDays: 90, names: { regulars: 'Repeat customers', big: 'VIPs' } }),
    money: 'Sales', signals: [['reviews', 'Reviews', 'What customers say about you and similar shops'], ['trends', 'Trending products', 'What is selling in your category'], ['competitors', 'Competitor launches', 'New products and prices from similar brands']], ideal: 'Boutiques that stock brands like ours' },
  { id: 'services', name: 'Professional services', examples: 'Agency, consulting, legal, accounting',
    kinds: [['agency', 'Agency'], ['consulting', 'Consulting'], ['legal', 'Legal'], ['freelance', 'Freelancer or studio'], ['recruiting', 'Recruiting']],
    person: 'contact', people: 'Contacts', track: 'bookings', moment: 'Signed deal',
    stages: ['lead', 'intro_call', 'proposal', 'won', 'active', 'past', 'excluded'],
    groups: G({ regularMin: 2, regularDays: 365, atRiskDays: 120, names: { regulars: 'Repeat contacts', big: 'Top contacts', atrisk: 'Gone quiet', never: 'No deal yet' } }),
    money: 'Revenue', signals: [['funding', 'Funding rounds', 'Startups that just raised and may need help'], ['hiring', 'Hiring posts', 'Companies hiring for what you do'], ['launches', 'Launches', 'Product launches and rebrands']], ideal: 'Series A startups hiring their first marketer' },
  { id: 'health', name: 'Health & wellness', examples: 'Clinic, gym, studio, spa',
    kinds: [['clinic', 'Clinic or practice'], ['gym', 'Gym'], ['studio', 'Yoga or fitness studio'], ['spa', 'Spa or salon'], ['coach', 'Coach or therapist']],
    person: 'member', people: 'Members', track: 'bookings', moment: 'First visit',
    stages: ['lead', 'trial', 'member', 'lapsed', 'excluded'],
    groups: G({ regularMin: 4, regularDays: 30, atRiskDays: 30, names: { new: 'New members', regulars: 'Regulars', atrisk: 'Missing visits', never: 'Not visited yet' } }),
    money: 'Revenue', signals: [['reviews', 'Reviews', 'What people say about you and nearby studios'], ['openings', 'New offices nearby', 'Companies moving in around you'], ['events', 'Local events', 'Races, fairs and wellness events']], ideal: 'Companies nearby that offer wellness benefits' },
  { id: 'realestate', name: 'Real estate', examples: 'Agent, broker, property manager',
    kinds: [['agent', 'Agent or broker'], ['manager', 'Property manager'], ['developer', 'Developer'], ['rentals', 'Short-term rentals']],
    person: 'lead', people: 'Leads', track: 'leads', moment: 'New enquiry',
    stages: ['enquiry', 'viewing', 'offer', 'closed', 'past', 'excluded'],
    groups: G({ regularMin: 2, regularDays: 730, atRiskDays: 180, names: { new: 'New enquiries', regulars: 'Repeat contacts', big: 'Biggest deals', atrisk: 'Gone quiet', never: 'No viewing yet' } }),
    money: 'Deal value', signals: [['listings', 'New listings', 'Listings and price changes in your area'], ['moves', 'Relocations', 'Companies moving staff to the area'], ['permits', 'Permits', 'New building permits nearby']], ideal: 'Families relocating to the area for work' },
  { id: 'software', name: 'Software & tech', examples: 'SaaS, app, developer tool, hardware',
    kinds: [['saas', 'SaaS'], ['app', 'Consumer app'], ['devtool', 'Developer tool'], ['hardware', 'Hardware'], ['ai', 'AI product']],
    person: 'user', people: 'Users', track: 'signups', moment: 'Signup',
    stages: ['lead', 'trial', 'active', 'paying', 'churned', 'excluded'],
    groups: G({ regularMin: 5, regularDays: 30, atRiskDays: 21, names: { new: 'New signups', regulars: 'Power users', big: 'Top accounts', atrisk: 'Churn risk', never: 'Never activated' } }),
    money: 'Revenue', signals: [['funding', 'Funding rounds', 'Companies that fit and just raised'], ['hiring', 'Hiring posts', 'Teams hiring for roles that use you'], ['competitor', 'Competitor users', 'People using a competitor, from public sources']], ideal: 'Teams of 10–50 engineers using a competitor' },
  { id: 'crypto', name: 'Crypto', examples: 'Protocol, exchange, wallet, DAO',
    kinds: [['defi', 'DeFi protocol'], ['exchange', 'Exchange'], ['perps','Perpetuals'], ['lend','Lending'], ['options', 'Options'], ['wallet', 'Wallet'], ['l1', 'L1 or L2'], ['dao', 'DAO or community']],
    person: 'wallet', people: 'Wallets', users: 'Users', track: 'wallets', moment: 'First trade or deposit',
    stages: ['prospect', 'contacted', 'replied', 'in_talks', 'activated', 'recurring', 'excluded'],
    groups: G({ regularMin: 20, regularDays: 90, atRiskDays: 30, names: { new: 'New users', regulars: 'Power users', big: 'Top volume', atrisk: 'Going quiet', never: 'Not activated' } }),
    money: 'Volume', signals: [['trades', 'Trades elsewhere', 'Volume on other venues, like Rysk or Hyperliquid'], ['whales', 'New whales', 'Large new wallets in your market'], ['expiring', 'Expiring positions', 'Options or loans ending soon']], ideal: 'Wallets trading options elsewhere with $100k+ in volume' },
  { id: 'education', name: 'Education', examples: 'School, course, tutoring, bootcamp',
    kinds: [['course', 'Online course'], ['school', 'School'], ['tutoring', 'Tutoring'], ['bootcamp', 'Bootcamp'], ['workshops', 'Workshops']],
    person: 'student', people: 'Students', track: 'signups', moment: 'Enrolment',
    stages: ['enquiry', 'trial_class', 'enrolled', 'alumni', 'excluded'],
    groups: G({ regularMin: 2, regularDays: 365, atRiskDays: 60, names: { new: 'New students', regulars: 'Returning students', big: 'Top enrolments', atrisk: 'Dropping off', never: 'Not enrolled yet' } }),
    money: 'Tuition', signals: [['events', 'School events', 'Open days and fairs nearby'], ['reviews', 'Reviews', 'What families say about you and similar schools'], ['enrolment', 'Enrolment season', 'Dates when people decide']], ideal: 'Parents in our district looking for after-school classes' },
  { id: 'nonprofit', name: 'Nonprofit', examples: 'Charity, foundation, community group',
    kinds: [['charity', 'Charity'], ['foundation', 'Foundation'], ['community', 'Community group'], ['church', 'Faith group'], ['club', 'Club or association']],
    person: 'supporter', people: 'Supporters', track: 'other', moment: 'First donation',
    stages: ['prospect', 'first_gift', 'regular_donor', 'major_donor', 'lapsed', 'excluded'],
    groups: G({ regularMin: 3, regularDays: 365, atRiskDays: 180, names: { new: 'New supporters', regulars: 'Regular donors', big: 'Major donors', atrisk: 'Lapsed donors', never: 'Not given yet' } }),
    money: 'Donations', signals: [['grants', 'Grants', 'New grants and deadlines'], ['sponsors', 'Local sponsors', 'Businesses that sponsor causes like yours'], ['events', 'Events', 'Community events to show up at']], ideal: 'Local businesses that sponsor community events' },
  { id: 'creative', name: 'Creative & media', examples: 'Artist, band, creator, publisher',
    kinds: [['music', 'Music'], ['creator', 'Creator'], ['publisher', 'Publisher or newsletter'], ['studio', 'Design or photo studio'], ['film', 'Film or video']],
    person: 'fan', people: 'Fans', track: 'orders', moment: 'First purchase',
    stages: ['follower', 'first_purchase', 'superfan', 'collaborator', 'excluded'],
    groups: G({ regularMin: 2, regularDays: 365, atRiskDays: 180, names: { new: 'New fans', regulars: 'Superfans', big: 'Top supporters', atrisk: 'Drifting away', never: 'Not bought yet' } }),
    money: 'Sales', signals: [['mentions', 'Mentions', 'Posts that mention you'], ['venues', 'Venues and curators', 'Places booking work like yours'], ['releases', 'Similar releases', 'What similar artists are putting out']], ideal: 'Venues and curators who book artists like us' },
  { id: 'other', name: 'Something else', examples: 'You name it',
    kinds: [],
    person: 'customer', people: 'Customers', track: 'other', moment: 'First event',
    stages: ['lead', 'contacted', 'in_conversation', 'customer', 'excluded'],
    groups: G(), money: 'Revenue', signals: [['mentions', 'Mentions', 'Where you are talked about'], ['competitors', 'Competitors', 'What similar businesses are doing']], ideal: 'Describe the people you want more of' }
];

export const sectorOf = id => SECTORS.find(s => s.id === id) || null;
