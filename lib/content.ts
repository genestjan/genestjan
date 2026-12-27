// ALL site copy lives here, taken from BRIEF.md Part 3.
// No hardcoded copy inside components. Edit this file to edit the site.
// House rules: first person only, British English, no em dashes.

export const site = {
  name: 'Genest Jan Ramirez',
  domain: 'https://genestjanramirez.com',
  email: 'genestjan@genestjanramirez.com',
  booking: 'https://calendly.com/genestjan/15min',
  whatsapp: '+63 918 990 5915',
  /** Tap-to-chat address, https://wa.me/ and the number without + or spaces.
   *  Empty means the number shows as plain text. Fill it in once the number is confirmed. */
  whatsappLink: '',
  linkedin: 'https://www.linkedin.com/in/genestjan',
  location: 'General Santos City, Philippines',
  jobTitle: 'Meta Ads, Funnels and Marketing Automation Specialist',
  title: 'Genest Jan Ramirez | Ads and Funnels for Coaches and Clinics',
  description:
    'I connect your ads, funnels, emails and calendar, so fewer enquiries get lost. For coaches, course creators, clinics and service businesses (UK, AU, US).',
  /** Web3Forms access key (free, web3forms.com). It is meant to be public.
   *  Empty means the contact form opens the visitor's own email app instead. */
  formKey: '',
};

/* 01 HERO */
export const hero = {
  eyebrow: 'FOR COACHES, COURSE CREATORS, CLINICS AND SERVICE BUSINESSES / UK, AU, US',
  h1: ['Your marketing', "isn't broken.", 'The wiring between', 'the pieces is.'],
  sub: "I'm Jan. I connect your ads, pages, emails and calendar, so an enquiry has a clear route to a booked call. You work with me directly, not an agency.",
  ctaPrimary: 'Book a free 15-minute call',
  ctaSecondary: 'See how it works',
  trust: '9+ YEARS · 25+ BUSINESSES · META ADS · KAJABI · GOHIGHLEVEL · FUNNELS · AUTOMATION',
};

/* 02 THE GAP */
export const gap = {
  eyebrow: '01 / THE PROBLEM',
  h2: 'Everything works. Nothing connects.',
  body: [
    'You run an ad. It gets clicks, so the ad is fine. The page loads, so the page is fine. Someone fills in the form, so the form is fine.',
    'Then the lead lands somewhere nobody checks. No email goes out. Nobody books. Three weeks later you look at your ad spend and wonder what you paid for.',
    'Every individual piece passed its own test. The customer still fell through the floor.',
    'Nobody wants to own that gap. You have to understand the ads, the pages, the emails and the tracking all at once.',
    'That is the part I own.',
  ],
  cards: [
    { quote: 'I post every day and nothing happens.', diagnosis: 'The post leads nowhere. Content without a next step is a hobby.' },
    { quote: 'I get leads but nobody books.', diagnosis: 'It is usually not the ad. It is the twenty minutes after the click.' },
    { quote: 'None of my tools talk to each other.', diagnosis: 'Five subscriptions, zero integrations. You are the integration.' },
    { quote: "I don't know what made money.", diagnosis: 'Nobody set up the tracking, so every decision is a guess.' },
    { quote: "I've run out of hours.", diagnosis: 'You are doing work that a workflow should be doing.' },
    { quote: 'If I stop, the leads stop.', diagnosis: 'You have a job with extra steps. You do not have a system yet.' },
  ],
};

/* 03 THE SYSTEM */
export const system = {
  eyebrow: '02 / THE APPROACH',
  h2: 'One route. Fourteen stops. I work all of them.',
  body: [
    'Industrial engineering has one core habit: before you fix anything, you map the flow and find the step that holds it up. Everything else is guessing with confidence.',
    'Your customer takes a route from first seeing you to paying you. It has more steps than most people count. Press any gear to see what I do there.',
  ],
  nodes: [
    { id: 'strategy', label: 'Strategy', detail: 'I work out who you are talking to and what you are offering them, before you spend anything.' },
    { id: 'content', label: 'Content', detail: 'I plan and make the posts, videos, articles and free downloads that earn attention.' },
    { id: 'social', label: 'Social', detail: 'I publish, reply and look after your community, and I track what works and why.' },
    { id: 'meta-ads', label: 'Meta Ads', detail: 'I build, launch and improve Facebook and Instagram ads for leads, sales and messages.' },
    { id: 'landing', label: 'Landing Page', detail: 'I design and build the page people reach after the click. It has one job: get them to act.' },
    { id: 'funnel', label: 'Funnel', detail: 'I join the steps up, from a free download or webinar to a booking or a sale.' },
    { id: 'form', label: 'Form', detail: 'I ask for what you need to know, and nothing that scares people off.' },
    { id: 'crm', label: 'CRM', detail: 'This is your contact list. I put every lead in the right place in GoHighLevel, Kajabi or HubSpot, so nobody gets lost.' },
    { id: 'tag', label: 'Tag', detail: 'I label people by what they asked for, so the follow-up fits them.' },
    { id: 'workflow', label: 'Workflow', detail: 'I set up the message, task or reminder that goes out by itself when something happens.' },
    { id: 'email', label: 'Email', detail: 'I write and build the follow-up emails that keep the conversation going while you work.' },
    { id: 'booking', label: 'Booking', detail: 'I connect your calendar, send reminders and follow up on no-shows.' },
    { id: 'sale', label: 'Sale', detail: 'I set up the checkout, the ways to pay and what the buyer gets next.' },
    { id: 'report', label: 'Report', detail: 'I tell you what worked, what did not, and what I would change next month.' },
  ],
  closing: 'Most people can do a few of these. I look after the gaps in between, which is where enquiries go missing.',
};

/* 04 ABOUT */
export const about = {
  eyebrow: '06 / WHO YOU’D BE WORKING WITH',
  h2: "I'm Jan. I like finding out why things are broken.",
  body: [
    "I'm Genest Jan Ramirez. I live in General Santos City in the southern Philippines and work for clients in the UK, Australia and the US. I've worked remotely for over nine years.",
    'I trained as an Industrial Engineer. That is the study of how work flows, where it jams and what that costs. Swap "factory floor" for "customer journey" and it is the same job.',
    'So I ask a lot of questions. Where did this lead come from? What happens after they submit? Who follows up? It is annoying at the start, and it is the reason things work later.',
    'I started with admin work, then social media, then video, then ads. Over the years it moved from "do this task" to "design the thing that makes the task unnecessary".',
    'I keep my client list small on purpose, so the people I work with get someone who knows their business.',
    "Outside work I'm a husband and a father of four. I build small side projects for fun, and I have an obsession with local AI models and EVs that my wife has learned to live with.",
  ],
  stats: [
    { value: 9, suffix: '+', label: 'years remote' },
    { value: 25, suffix: '+', label: 'businesses supported' },
    { value: 65, suffix: '', label: 'hours/week capacity' },
    { value: 3, suffix: '', label: 'languages spoken' },
  ],
  languages: 'English (UK and US conventions) · Filipino · Cebuano',
};

/* 05 SERVICES */
export const services = {
  eyebrow: '03 / SERVICES',
  h2: 'Ten things. All of them connected.',
  intro: 'You do not need all of it. Most people start with one broken thing. Whichever one you pick, I understand what it plugs into.',
  more: 'See what is included',
  /** Headings on the ten service pages. */
  page: {
    signs: 'You probably need this if',
    included: 'What is included',
    steps: 'How I do it',
    proof: 'Where I have done it',
    proofLink: 'See more of my work',
    questions: 'Questions people ask',
    related: 'It plugs into',
  },
  /** Each service has its own page. `body` also shows on the home page.
   *  Keep the title under 40 characters and the description under 155. */
  items: [
    {
      n: '01', slug: 'digital-marketing-strategy',
      title: 'Digital Marketing Strategy',
      seoTitle: 'Digital Marketing Strategy for Coaches',
      seoDescription: 'Know what to fix first. I map how people find you, enquire and pay, then give you a plan in order. For coaches, clinics and service businesses.',
      body: 'The part most people skip. Who you are talking to, what you are offering, and what to do first. Before anything gets built or boosted.',
      tags: ['Audience research', 'Offer positioning', 'Customer journey mapping', 'Campaign planning', 'Channel strategy', 'Budget allocation'],
      signs: [
        'You are busy on every channel and cannot say which one brings clients.',
        'People keep asking you what it is you offer.',
        'You are about to pay for ads or a website, and nobody has checked the order.',
      ],
      steps: [
        { title: 'Map', body: 'I map the route from first contact to payment, the way it works today.' },
        { title: 'Find', body: 'I look for the step where people stop.' },
        { title: 'Decide', body: 'We agree who you are talking to, what you offer them and which channel comes first.' },
        { title: 'Plan', body: 'You get the order of work: what to do first, what to leave, and what to measure.' },
      ],
      proof: 'For an Australian allied health practice, I worked on the launch of two group programmes and wrote a playbook of the whole customer journey, so it survives staff changes.',
      questions: [
        { q: 'Can I take the plan and do it myself?', a: 'Yes. Once it is done, the plan is yours. If part of it is something you can do this week, I will say so.' },
        { q: 'Do I need a strategy if I only want one thing fixed?', a: 'Not always. I check what that one thing connects to, so the fix does not move the problem somewhere else.' },
        { q: 'How do you choose which channel comes first?', a: 'I start with where your clients already find you, then look at what you have the time and budget to keep up. One channel done properly beats five done now and then.' },
      ],
      related: ['landing-pages-and-funnels', 'meta-ads', 'marketing-automation'],
    },
    {
      n: '02', slug: 'meta-ads',
      title: 'Meta Ads and Media Buying',
      seoTitle: 'Facebook and Instagram Ads for Coaches',
      seoDescription: 'Facebook and Instagram ads for coaches, course creators and clinics, judged on cost per booked call. Campaigns, tracking and a plain monthly report.',
      body: 'Facebook and Instagram ads built around booked calls, not likes. I look at what each booked call costs, how good the leads are, and where people drop out after the click.',
      tags: ['Campaign strategy and build', 'Audience testing', 'Creative direction', 'Lead, sales and message campaigns', 'Tracking setup (Meta Pixel and Conversions API)', 'Budget management', 'Plain monthly report'],
      signs: [
        'You get clicks but few enquiries.',
        'You get leads, but nobody books.',
        'You boost posts and hope.',
        'You cannot tell which ad brought the client.',
      ],
      steps: [
        { title: 'Check what happens after the click', body: 'I look at the page, the form and the follow-up first. If they leak, more ads only make the leak bigger.' },
        { title: 'Build', body: 'I set up the campaign, the audiences and the tracking, so we can see which ads lead to bookings. For health businesses, we agree first what may be shared with Meta.' },
        { title: 'Test', body: 'I test audiences and ads. I keep what brings booked calls and stop what does not.' },
        { title: 'Report', body: 'Once a month you see what it cost, what came in and what I would change.' },
      ],
      proof: 'For a UK occupational therapy coaching brand, I plan and manage the Meta ads, and I report ad results separately from funnel results. That way the right thing gets fixed.',
      questions: [
        { q: 'How much should I spend on ads?', a: 'It depends on your price and how many calls you can take. We work that out before you spend anything.' },
        { q: 'I have tried ads and they did not work. What would be different?', a: 'I look past the ad. Often the ad is fine and the trouble starts after the click. I tell you what I find before we spend more.' },
        { q: 'Do you work with health businesses?', a: 'Yes. I have worked with occupational therapy, allied health and sensory health clients. Health advertising has extra rules, so I keep the claims plain and ask you to check the wording before it runs.' },
      ],
      related: ['landing-pages-and-funnels', 'marketing-automation', 'digital-marketing-strategy'],
    },
    {
      n: '03', slug: 'website-design',
      title: 'Website Design and Development',
      seoTitle: 'Website Design for Coaches and Clinics',
      seoDescription: 'Fast websites built to bring enquiries. Custom, Squarespace, Wix, Kajabi or GoHighLevel, with the words, domain, tracking and phone speed handled.',
      body: 'Fast websites built to bring enquiries, not only to look nice. I also handle the technical end most people would rather not touch.',
      tags: ['Custom site builds', 'Squarespace, Wix, Kajabi, GoHighLevel', 'Page structure', 'Copywriting', 'Domain and DNS setup', 'Speed on phones', 'Analytics and tracking'],
      signs: [
        'People visit but nobody gets in touch.',
        'Your site is slow on a phone.',
        'You do not know what DNS is and would like to keep it that way.',
      ],
      steps: [
        { title: 'Structure', body: 'We decide the one thing each page should get people to do.' },
        { title: 'Words', body: 'I write the copy, starting from the problem your visitor has.' },
        { title: 'Build', body: 'I build it on the platform that suits you, not the one that suits me.' },
        { title: 'Launch', body: 'I connect the domain, set up the tracking, and check it on phones before it goes live.' },
      ],
      proof: 'I built the full website for a grassroots youth football club, along with its certificates and governance documents. It was unpaid community work. I also built the site you are reading now.',
      questions: [
        { q: 'Which platform should I use?', a: 'The one you will keep using. If you already sell courses in Kajabi, a second platform may only add work. If you need something unusual, a custom build gives more freedom.' },
        { q: 'Will I be able to edit it myself?', a: 'On Squarespace, Wix, Kajabi and GoHighLevel, yes. A custom build is different, so we agree who looks after it before I start.' },
        { q: 'Can you fix the site I already have?', a: 'Usually, yes. I look at it first, then tell you whether it is worth keeping.' },
      ],
      related: ['landing-pages-and-funnels', 'app-development', 'digital-marketing-strategy'],
    },
    {
      n: '04', slug: 'landing-pages-and-funnels',
      title: 'Landing Pages and Funnels',
      seoTitle: 'Kajabi and GoHighLevel Funnel Builder',
      seoDescription: 'Landing pages, webinar funnels and booking funnels in Kajabi or GoHighLevel, built as one journey from the first click to the follow-up emails.',
      body: 'Free downloads, webinars, sales pages and booking pages, built as one journey. A great page with a broken follow-up is still a broken funnel.',
      tags: ['Free download funnels', 'Low-priced first offers', 'Live and recorded webinar funnels', 'Sales pages', 'Booking funnels', 'Checkout and payment options', 'Conversion tracking', 'Testing one version against another'],
      signs: [
        'People take your free download and you never hear from them again.',
        'Your webinar gets sign-ups but few bookings or sales.',
        'You have half a funnel in Kajabi or GoHighLevel and no time to finish it.',
      ],
      steps: [
        { title: 'Map', body: 'I draw the whole path, from the first click to the booking or the sale.' },
        { title: 'Build', body: 'I build the pages, forms, checkout and emails.' },
        { title: 'Test it like a stranger', body: 'I fill in the form, open the emails and book the call, to see where it breaks.' },
        { title: 'Improve', body: 'Once people come through, I track where they stop and test a change.' },
      ],
      proof: 'For a paediatric sensory health practice in Melbourne, I built a Kajabi course and an evergreen webinar funnel around it: sign-up page, watch page, replay emails and a checkout with three ways to pay.',
      questions: [
        { q: 'Kajabi or GoHighLevel?', a: 'If you sell courses or memberships, Kajabi usually fits. If you live on enquiries and appointments, GoHighLevel usually does. I have built in both, and I would rather use what you already pay for.' },
        { q: 'What is an evergreen webinar?', a: 'A recorded class that people can sign up for and watch on any day, with the emails sent for you. You teach it once.' },
        { q: 'Can you finish a funnel someone else started?', a: 'Usually, yes. I check it first, then tell you whether to repair it or rebuild it.' },
      ],
      related: ['meta-ads', 'marketing-automation', 'website-design'],
    },
    {
      n: '05', slug: 'app-development',
      title: 'Basic App Development',
      seoTitle: 'Quizzes, Calculators and Small Web Apps',
      seoDescription: 'Quizzes, calculators, lead capture tools and simple web apps for coaches and service businesses, for the jobs a normal web page cannot do.',
      body: 'Small, useful tools for the jobs a web page cannot do. Calculators, quizzes, lead capture apps and simple web apps.',
      tags: ['Web app builds', 'Games and interactive tools', 'Apps that work on phones', 'Lead capture apps', 'Calculators and quizzes'],
      signs: [
        'You do the same sum for every client.',
        'You want a quiz or a calculator, not another PDF.',
        'You have pushed a web page to do a job it was not built for.',
      ],
      steps: [
        { title: 'One job', body: 'We agree the one job the tool does, and what it leaves out.' },
        { title: 'Show early', body: 'You see a simple version first, so we find out early if we understood it differently.' },
        { title: 'Build', body: 'I build it for phones first and keep it light.' },
        { title: 'Connect', body: 'If it collects leads, I connect it to your contact list and follow-up.' },
      ],
      proof: 'I built a small football game that runs on a phone for a youth club, as something fun for its community.',
      questions: [
        { q: 'What will you not build?', a: 'Complex custom software. If you need a large system with a support team behind it, you need a software company, and I will say so.' },
        { q: 'Will it be in the app store?', a: 'Most of these run in the browser. People open a link and there is nothing to install.' },
        { q: 'Can a quiz bring me leads?', a: 'It can, if the result is useful and something happens afterwards. I build both halves.' },
      ],
      related: ['website-design', 'landing-pages-and-funnels', 'lead-generation'],
    },
    {
      n: '06', slug: 'lead-generation',
      title: 'Lead Generation',
      seoTitle: 'Lead Generation and Appointment Setting',
      seoDescription: 'Research, cold email, LinkedIn and direct messages in your voice, then qualifying and booking. Tracked by replies, bookings and people who show up.',
      body: 'Finding the right people and starting the conversation. Research, outreach, qualifying and booking, in your voice and only as far as you are happy with.',
      tags: ['Prospect research and list building', 'Apollo and LinkedIn Sales Navigator', 'Personalised cold email', 'Instagram and Facebook messages', 'LinkedIn outreach', 'Lead qualification', 'Appointment setting', 'Reply, booking and show-up tracking'],
      signs: [
        'You only get clients by referral and want a second source.',
        'You know who you want to reach and have no time to reach them.',
        'You send messages in bursts, then stop when work gets busy.',
      ],
      steps: [
        { title: 'List', body: 'I research the people who fit, using Apollo and LinkedIn Sales Navigator.' },
        { title: 'Write', body: 'I write messages that sound like you. You see the wording before it goes out.' },
        { title: 'Reach', body: 'I send, reply and follow up by email, LinkedIn or direct message.' },
        { title: 'Book', body: 'I check that people fit, book them in, and count replies, bookings and show-ups.' },
      ],
      proof: 'For a healthcare cybersecurity brand, I ran lead generation aimed at dental practices in several states: research, list building, outreach and appointment setting.',
      questions: [
        { q: 'Is this spam?', a: 'It should not be. I contact people who fit, for a reason I can explain, and I stop when they ask. Rules for cold email differ between countries, so we check the ones that apply to you first.' },
        { q: 'Do the messages come from me?', a: 'They go out in your voice, and you decide how far they go.' },
        { q: 'Can you promise a number of calls?', a: 'No. Anyone who promises that is guessing. I show you replies, bookings and show-ups, so you can judge it on numbers.' },
      ],
      related: ['marketing-automation', 'meta-ads', 'digital-marketing-strategy'],
    },
    {
      n: '07', slug: 'social-media-marketing',
      title: 'Social Media Marketing',
      seoTitle: 'Social Media Marketing for Coaches',
      seoDescription: 'A plan, posts, publishing and replies on the platforms your clients use, and a next step for the people who like what they see. For coaches and clinics.',
      body: 'Strategy, content, publishing and replies, on the platforms that matter for your business rather than all of them at once.',
      tags: ['Facebook', 'Instagram', 'LinkedIn', 'YouTube', 'TikTok', 'X', 'Medium', 'Content strategy and calendars', 'Copywriting', 'Graphic design', 'Community management', 'Reporting'],
      signs: [
        'You post every day and nothing happens.',
        'You post when you remember.',
        'You are on five platforms and none of them feels alive.',
      ],
      steps: [
        { title: 'Choose', body: 'We pick the platforms your clients really use.' },
        { title: 'Plan', body: 'I build a content calendar you can keep up with.' },
        { title: 'Make', body: 'I write, design and publish.' },
        { title: 'Reply and report', body: 'I look after comments and messages, and show you what worked.' },
      ],
      proof: 'For a cooking club, I rebuilt the social media across YouTube and other channels, planned the calendar, and made the videos and pictures. The client’s own words are on the home page.',
      questions: [
        { q: 'Do I have to be on camera?', a: 'No, but people buy from people, so a little of you helps. I can work from recordings, photos and your own words.' },
        { q: 'Do I need to be on every platform?', a: 'No. Two you keep up beat five you abandon.' },
        { q: 'Will posting bring me clients on its own?', a: 'Rarely. A post needs somewhere to send people. That is why I look at the page and the follow-up as well.' },
      ],
      related: ['video-and-photo-editing', 'podcast-production', 'landing-pages-and-funnels'],
    },
    {
      n: '08', slug: 'video-and-photo-editing',
      title: 'Video and Photo Editing',
      seoTitle: 'Video and Photo Editing for Coaches',
      seoDescription: 'Reels, Shorts and YouTube videos with captions, thumbnails and motion graphics, plus photo retouching. One recording turned into many posts.',
      body: 'Short and long videos, cut for the platform they are going on. One recording can become many posts.',
      tags: ['Reels, Shorts and TikToks', 'Long-form YouTube', 'Talking head and promotional video', 'Captions and subtitles', 'Motion graphics', 'Photo retouching and product pictures', 'Thumbnails', 'Turning one recording into many posts'],
      signs: [
        'You have hours of recordings nobody has seen.',
        'You record, and then it waits weeks for an edit.',
        'You post the same clip everywhere and it does well nowhere.',
      ],
      steps: [
        { title: 'Send', body: 'You send the raw recording. It does not have to be tidy.' },
        { title: 'Cut', body: 'I cut it for the platform it is going on, with captions.' },
        { title: 'Finish', body: 'I add motion graphics, thumbnails and clean pictures where they help.' },
        { title: 'Reuse', body: 'I pull shorter clips out of the long one, so one recording does more work.' },
      ],
      proof: 'I edited a steady run of property walkthrough videos for agents in the north and west of Melbourne, cut for social media and listing sites.',
      questions: [
        { q: 'What do you edit with?', a: 'Mostly Descript, Adobe and Canva.' },
        { q: 'Can you work with phone footage?', a: 'Yes. Clear sound matters more than an expensive camera.' },
        { q: 'Do you edit photos too?', a: 'Yes. Retouching, product pictures and thumbnails.' },
      ],
      related: ['podcast-production', 'social-media-marketing', 'website-design'],
    },
    {
      n: '09', slug: 'podcast-production',
      title: 'Podcast Production',
      seoTitle: 'Podcast Editing for Coaches',
      seoDescription: 'You record, I do the rest: audio and video editing, show notes, publishing, guests and clips. I currently run a weekly show from start to finish.',
      body: 'From raw recording to published episode to the clips that promote it. I currently run a weekly podcast from start to finish.',
      tags: ['Audio and video editing', 'Show notes and descriptions', 'Scheduling and publishing', 'Guest coordination', 'Clips and Reels', 'Titles and descriptions for search', 'Distribution'],
      signs: [
        'You like recording and dread everything after it.',
        'Episodes go out late, or not at all.',
        'Good episodes go out and nobody hears about them.',
      ],
      steps: [
        { title: 'Edit', body: 'I edit the audio and the video.' },
        { title: 'Publish', body: 'I write the show notes, schedule the episode and publish it.' },
        { title: 'Guests', body: 'I help coordinate your guests, so you can turn up and talk.' },
        { title: 'Promote', body: 'I cut clips and Reels from each episode.' },
      ],
      proof: 'I spent four years producing a long-form interview podcast and a separate interview show: audio, video, show notes, publishing and clips.',
      questions: [
        { q: 'Do I need video as well as audio?', a: 'No, but video gives you clips, and clips give new people a way to find the show.' },
        { q: 'Can you take over a show that is already running?', a: 'Yes. Send me the last few episodes and tell me what annoys you about making them.' },
        { q: 'Do you help people find the show?', a: 'Yes. Titles, descriptions and show notes are part of the job.' },
      ],
      related: ['video-and-photo-editing', 'social-media-marketing', 'marketing-automation'],
    },
    {
      n: '10', slug: 'marketing-automation',
      title: 'Marketing Automation and Virtual Assistance',
      seoTitle: 'GoHighLevel and Kajabi Automation',
      seoDescription: 'GoHighLevel, Kajabi and Zapier set up so new enquiries get a reply and a reminder. Repairs to automations that stopped, plus virtual assistant help.',
      body: 'The part that joins everything up, plus the daily work that keeps it moving. When someone enquires, the next step happens without you having to remember it.',
      tags: ['GoHighLevel and Genie AI', 'Kajabi', 'Zapier and built-in connections', 'Contact list and sales stages', 'Email automation', 'Passing data between tools (webhooks)','Commission and affiliate tracking', 'Written procedures', 'Project coordination', 'Inbox and calendar management', 'Reporting setup'],
      signs: [
        'Leads sit in an inbox until you have time.',
        'Your tools do not talk to each other, so you copy and paste.',
        'Something used to send emails, and you are not sure it still does.',
        'If you take a week off, everything stops.',
      ],
      steps: [
        { title: 'Trace', body: 'I follow one enquiry through your tools and write down every step.' },
        { title: 'Build', body: 'I build the emails, reminders and stages in GoHighLevel, Kajabi or Zapier.' },
        { title: 'Test', body: 'I send test leads through it until it does what it should.' },
        { title: 'Look after', body: 'I write down how it works and keep an eye on it, so it does not fail quietly.' },
      ],
      proof: 'For a health practice that sells a course, I found an email automation that had been sending nothing for a long time without telling anyone, and fixed it. For a UK occupational therapy coaching brand, I look after commission tracking and monthly reporting.',
      questions: [
        { q: 'Which tools do you work with?', a: 'GoHighLevel and Genie AI, Kajabi, Zapier, HubSpot, Klaviyo and MailerLite.' },
        { q: 'Can you fix an automation that stopped working?', a: 'Usually, yes. I find out what it was meant to do, then where it stops.' },
        { q: 'Do you also do day-to-day admin?', a: 'Yes. Inbox, calendar, project coordination and written procedures, as part of keeping the system running.' },
      ],
      related: ['landing-pages-and-funnels', 'meta-ads', 'podcast-production'],
    },
  ],
};

/* 06 WORK */
export const work = {
  eyebrow: '04 / PROOF',
  h2: "Things I've built.",
  intro: 'A sample of the last few years. I describe what I built, not what it earned, because those numbers belong to my clients.',
  filters: ['All', 'Websites', 'Funnels', 'Meta Ads', 'Automation', 'Content', 'Video', 'Podcast', 'Apps'],
  cases: [
    {
      id: 'a', cats: ['Websites', 'Funnels', 'Meta Ads', 'Automation', 'Podcast'],
      sector: 'UK occupational therapy coaching brand', period: 'Since 2024',
      title: 'Full digital operations for a UK occupational therapy coaching brand',
      problem: 'The ads, the funnel and the reporting had to work as one system.',
      built: 'I plan and manage the Meta ads. I built a low-priced first offer in Kajabi for the US and rebuilt it in GoHighLevel for the UK. I also run the weekly podcast, the YouTube and blog publishing, the follow-up emails, the commission tracking and a monthly report that shows the ads and the funnel separately.',
      stack: ['Meta Ads', 'Kajabi', 'GoHighLevel', 'Genie AI', 'Descript', 'Google Workspace'],
    },
    {
      id: 'b', cats: ['Funnels', 'Websites', 'Automation'],
      sector: 'Paediatric sensory health practice, Melbourne', period: '',
      title: 'Evergreen webinar funnel and course',
      problem: 'Strong clinical knowledge, and no way to share it with many people at once.',
      built: 'A full Kajabi course with timed lessons and a checkout with three ways to pay. Then a webinar people can watch on any day, with a sign-up page, a watch page and replay emails, all tested. I also found and fixed an email automation that had been sending nothing.',
      stack: ['Kajabi', 'Meta Ads', 'Google Workspace'],
    },
    {
      id: 'c', cats: ['Funnels', 'Content', 'Automation', 'Websites'],
      sector: 'Australian allied health practice', period: '',
      title: 'Group programme launch',
      problem: 'Moving from one-to-one work to groups and memberships, and needing the marketing to support it.',
      built: 'Launch campaigns for two group programmes, in person and online. A sales approach for a programme aimed at rehabilitation consultants and insurers. Materials for two national conferences, and a playbook of the whole customer journey, so it survives staff changes.',
      stack: ['Kajabi', 'Squarespace', 'MailerLite', 'Meta Business Suite', 'LinkedIn', 'Stripe'],
    },
    {
      id: 'd', cats: ['Content', 'Meta Ads'],
      sector: 'Healthcare cybersecurity brand', period: '',
      title: 'Trust-building content and lead generation',
      problem: 'Selling compliance and security to practice owners, who buy on trust and not on discounts.',
      built: 'Educational content that puts the founder forward as the person to ask. Then lead generation for dental practices in several states: research, list building, outreach and appointment setting.',
      stack: ['Apollo', 'LinkedIn Sales Navigator', 'Meta Ads', 'Email automation'],
    },
    {
      id: 'e', cats: ['Websites', 'Apps', 'Content'],
      sector: 'Grassroots youth football club', period: '',
      title: 'Complete digital setup for a community club',
      problem: 'No website, no governance documents and no way to reach parents.',
      built: 'A full club website, certificates and governance documents, and a small football game that runs on a phone. Unpaid community work, included because it shows the full range in one project.',
      stack: ['HTML5', 'JavaScript', 'Canva'],
    },
    {
      id: 'f', cats: ['Video'],
      sector: 'Melbourne real estate', period: '',
      title: 'Property video editing',
      problem: '',
      built: 'A steady run of property walkthrough videos for agents across the north and west of Melbourne, cut for social media and listing sites.',
      stack: ['Descript', 'Adobe', 'Canva'],
    },
    {
      id: 'g', cats: ['Podcast', 'Video'],
      sector: 'Two independent shows', period: 'Four years',
      title: 'Podcast and video editing',
      problem: '',
      built: 'Production for a long-form interview podcast and a separate interview show: audio and video editing, show notes, publishing, and clips for social media.',
      stack: ['Descript', 'Canva'],
    },
    {
      id: 'h', cats: ['Content'],
      sector: 'Cooking club and food brand', period: '',
      title: 'Social media rebuild',
      problem: '',
      built: 'A rebuilt presence on YouTube and other channels, a full content calendar, and original videos and pictures, plus help with email campaigns. The client’s own words are below.',
      stack: ['Canva', 'YouTube', 'Email platform'],
    },
  ],
};

/* 07 INDUSTRIES */
export const industries = {
  eyebrow: '08 / WHERE I’VE WORKED',
  h2: 'Sectors I already understand.',
  body: 'I have worked in all of these, so we are not starting from zero.',
  items: [
    { name: 'Occupational therapy and allied health', note: 'Ads, funnels and operations for coaching and clinical brands in the UK and Australia' },
    { name: 'Paediatric and sensory health', note: 'Courses, webinar funnels and marketing for parents' },
    { name: 'Healthcare compliance and cybersecurity', note: 'Educational marketing for practice owners' },
    { name: 'Coaching and consulting', note: 'Funnels, memberships and launches' },
    { name: 'Course creators and educators', note: 'Kajabi courses, timed lessons, checkout and community' },
    { name: 'Real estate', note: 'Listing videos, agent branding and social content in Australia' },
    { name: 'Property investment and finance', note: 'Social media and content' },
    { name: 'Podcasting and media', note: 'Full production for independent shows' },
    { name: 'Food, hospitality and lifestyle', note: 'Content, video and channel growth' },
    { name: 'Ecommerce and dropshipping', note: 'Store operations, product content and social media ads' },
    { name: 'Logistics and industrial', note: 'Content and social for supply chain businesses' },
    { name: 'Community and grassroots sport', note: 'Websites, documents and small tools' },
  ],
};

/* 08 STACK */
export const stack = {
  eyebrow: '09 / TOOLS',
  h2: "Platforms I use, not ones I've read about.",
  body: 'If you use something that is not on this list, ask. I will tell you straight whether I can pick it up.',
  groups: [
    { name: 'Advertising and social', tools: ['Meta Ads Manager', 'Meta Business Suite', 'Facebook', 'Instagram', 'LinkedIn', 'YouTube', 'TikTok', 'X'] },
    { name: 'CRM and automation', tools: ['GoHighLevel', 'Genie AI', 'Kajabi', 'HubSpot', 'Zapier', 'Klaviyo', 'MailerLite', 'Webhooks'] },
    { name: 'Sites and funnels', tools: ['Kajabi', 'Squarespace', 'Wix', 'GoDaddy', 'Domain settings (DNS)', 'HTML', 'CSS', 'JavaScript'] },
    { name: 'Content and video', tools: ['Descript', 'Canva', 'Adobe', 'CapCut'] },
    { name: 'Lead generation', tools: ['Apollo', 'LinkedIn Sales Navigator', 'Instagram DM', 'Facebook', 'Cold email platforms'] },
    { name: 'Projects and messages', tools: ['Monday.com', 'ClickUp', 'Notion', 'Slack', 'Zoom', 'Google Workspace'] },
    { name: 'Commerce and scheduling', tools: ['Stripe', 'Calendly', 'Zanda'] },
    { name: 'AI and emerging', tools: ['Claude', 'ChatGPT', 'Local AI models', 'AI content and lead workflows'] },
  ],
};

/* MID-PAGE CALL TO ACTION
   Sits between the proof and the rest of the page. Same offer as the contact
   section, said to someone who has just finished reading the case studies. */
export const cta = {
  eyebrow: 'THE NEXT FIFTEEN MINUTES',
  h2: 'Want me to look at yours?',
  body: 'Tell me where your leads come from and what happens to them after they land. I will tell you where I think the money is leaking. If the fix is something you can do yourself this week, I will say that instead of selling you anything.',
  button: 'Book a free 15-minute call',
  points: ['Free, and there is no pitch at the end', 'You keep the diagnosis either way', 'I will say no if I am not the right fit'],
  note: 'Rather write first?',
};

/* PROCESS */
export const process = {
  eyebrow: '07 / PROCESS',
  h2: 'Four steps. No mystery.',
  steps: [
    { n: '01', title: 'Map', body: 'We get on a call and I ask how your business works right now. Where leads come from, what happens to them, what you are paying for and what you are guessing about. It is free and takes 15 minutes.' },
    { n: '02', title: 'Find the jam', body: 'I look at the route your customers take today. Then I tell you where people drop out and what I would fix first, whether or not you hire me. If you can fix it yourself in an afternoon, I will tell you that.' },
    { n: '03', title: 'Build', body: 'We agree what I will build, then I build it. You see it as it grows, not in one big reveal. The worst time to find out we understood the brief differently is the day I hand it over.' },
    { n: '04', title: 'Run and report', body: 'Most of this work does not finish. It runs. I look after it, and once a month you get a plain report, including the parts that did not work.' },
  ],
};

/* 10 EXPERIENCE */
export const experience = {
  eyebrow: '10 / TRACK RECORD',
  h2: "Nine years inside other people's businesses.",
  current: [
    { period: '2024 – present', client: 'OT Freedom Collective (UK)', role: 'Digital Marketing Operator, full digital operations', url: '' },
  ],
  featured: [
    { period: 'Feb 2023 – Dec 2024', client: 'Tyran Mobray', role: 'Social Media Marketing Specialist', url: 'https://www.tyranmowbray.com/' },
    { period: 'May 2020 – Dec 2024', client: 'The Speed Up Co.', role: 'Social Media Marketing Specialist', url: 'https://thespeedupco.com/' },
    { period: 'Jan 2021 – Dec 2024', client: 'Brendan D. Murphy / Truthiverse', role: 'Video and Podcast Editor', url: 'https://truthiverse.com/' },
    { period: 'Apr 2022 – Dec 2024', client: 'The Vijay Kailash Show', role: 'Video and Podcast Editor', url: 'https://vijaykailash.com/' },
    { period: 'Jul 2022 – Dec 2024', client: 'Dirty Boots Capital', role: 'Social Media Marketing Specialist', url: 'https://dirtybootscapital.com/' },
  ],
  full: [
    { period: 'Mar 2023 – Jun 2023', client: 'Bonicelli Cooking Club', role: 'Social Media Marketing Specialist', url: 'https://bonicellicookingclub.com/' },
    { period: 'Mar 2023 – Jun 2023', client: 'Merchant Mastery', role: 'Social Media Marketing Specialist', url: 'https://merchantmastery.io/' },
    { period: 'Apr 2023 – May 2023', client: 'Tara Fischer', role: 'Graphic Artist', url: 'https://www.tarafischer.com/' },
    { period: 'Oct 2022 – Jun 2023', client: 'Dynamics of Conversation', role: 'Social Media Marketing Specialist, Android and iOS App Creator, Website Manager', url: 'https://www.dynamicsofconversation.com/' },
    { period: 'Mar 2022 – Jul 2022', client: 'The Video Mentor', role: 'Social Media Marketing Specialist', url: 'https://videomentor.org/' },
    { period: 'Nov 2021 – Aug 2022', client: 'Simona Brath MacNally', role: 'Social Media Marketing Specialist', url: 'https://www.simonabrathmcnally.com/sbm-home' },
    { period: 'Nov 2021 – Feb 2022', client: 'Lola White Real Estate', role: 'Social Media Marketing Specialist', url: 'https://www.lolawhiterealestate.com/' },
    { period: 'Jul 2021 – Mar 2022', client: 'Century 21 Novocastrian', role: 'Social Media Marketing Specialist', url: 'https://c21novocastrian.com.au/' },
    { period: 'Jul 2020 – Dec 2021', client: 'Forging Excalibur', role: 'Social Media Marketing Specialist', url: 'https://forgingexcalibur.com.au/' },
    { period: 'Jun 2020 – Dec 2020', client: 'Rank Local Marketing', role: 'Social Media Manager', url: 'https://www.instagram.com/rank.local.marketing/' },
    { period: 'Nov 2019 – Aug 2021', client: 'Logisequence', role: 'Social Media Marketing Specialist', url: 'https://www.linkedin.com/company/logisequence/' },
    { period: 'Jan 2017 – Dec 2019', client: 'Kumoten Online Dropshipping', role: 'Virtual Assistant and Dropshipper', url: 'https://www.kumoten.com/' },
    { period: 'Jun 2017 – Jul 2018', client: 'Guido and Coop', role: 'Social Media Marketing Specialist', url: 'http://guidoandcoop.com/' },
    { period: 'Mar 2016 – Jun 2018', client: 'eCashy.com', role: 'Social Media Marketing Specialist', url: 'http://ecashy.com' },
  ],
  before: [
    { period: 'May 2017 – Jan 2021', client: 'Department of Education, Region XII', role: 'Administrative Assistant II', url: 'https://www.deped.gov.ph/regions/region-xii/' },
    { period: 'Jan 2016 – May 2017', client: 'LGU General Santos City, HRMDO', role: 'Administrative Assistant II', url: 'https://gensanhrmdo.org/home/' },
    { period: 'Oct 2015 – Dec 2015', client: 'LGU General Santos City, CEMCDO', role: 'Project Evaluation Officer II', url: 'https://cemcdo.gensantos.gov.ph/' },
    { period: 'Jul 2014 – Aug 2015', client: 'Coca-Cola Beverages Philippines', role: 'Preseller', url: 'https://www.coca-cola.com.ph/' },
    { period: 'Oct 2013 – Jul 2014', client: 'Gensan Shipyard and Machine Works', role: 'Senior Purchasing Canvasser', url: 'https://www.linkedin.com/company/gensan-shipyard-and-machine-works-inc/' },
    { period: 'Mar 2013 – May 2013', client: 'Commission on Elections, Philippines', role: 'PCOS Technician', url: 'https://comelec.gov.ph/' },
    { period: 'Sep 2011 – Jan 2013', client: 'San Miguel Brewery Inc.', role: 'Sales Logistics Specialist', url: 'https://www.sanmiguelbrewery.com.ph/welcome' },
  ],
  note: 'The corporate and government roles are here for a reason. Purchasing, project evaluation and sales logistics are where I learned that a process either has a measurable output or it does not exist.',
};

/* 11 TESTIMONIALS */
export const testimonials = {
  eyebrow: '05 / IN THEIR WORDS',
  h2: "What it's like to work with me.",
  items: [
    {
      name: 'Chef Laura Bonicelli', org: 'Bonicelli Cooking Club',
      quote: 'I strongly recommend Genest for social media management and website/admin support. Genest revamped my social media presence and significantly grew my social media numbers on YouTube and other channels. He evaluated and updated all of my platforms and used his strong organizational skills to develop a creative and achievable social media calendar. From there, he created the video and still content. Genest also successfully worked with my email campaigns and kept all of our projects on track. I know Genest would be an asset to any organization he works with.',
    },
    {
      name: 'Rogel Bito-on', org: '',
      quote: "Genest is highly knowledgeable in Social Media Marketing and very capable of quickly understanding his clients' business models. He always commits to deadlines and puts client satisfaction first. I am glad to have worked with Genest as I can work with him in several business functions without a worry and at a reasonable cost. I highly recommend Genest Jan.",
    },
  ],
};

/* 12 FAQ */
export const faq = {
  eyebrow: '11 / STRAIGHT ANSWERS',
  h2: 'The questions people actually ask.',
  items: [
    { q: 'What do you do, in one sentence?', a: 'I connect your ads, landing pages, emails, contact list and calendar, so a person who clicks can become a booked call without getting lost on the way.' },
    { q: 'Who do you work with?', a: 'Coaches, course creators, allied health practices and service businesses, mostly in the UK, Australia and the US. I also work with real estate and ecommerce. I am based in the Philippines and work online.' },
    { q: 'What does it cost?', a: 'It depends on the job, so I will not give you a number before I understand it. Ongoing work is a monthly fee. A one-off build is a fixed price. I will tell you which one suits you, even when it is the cheaper one.' },
    { q: 'Are you an agency?', a: 'No, and that is on purpose. You work with me directly. There is no account manager between you and the person doing the work.' },
    { q: 'What are your hours?', a: 'I am in the Philippines and I work UK, Australian and US hours. I will tell you at the start which ones I can commit to, rather than promise 24/7 and let you down.' },
    { q: 'Do you work with startups?', a: 'Yes, and it is some of my favourite work. If you have an idea and no system yet, that is a good time to get the structure right.' },
    { q: 'How quickly can you start?', a: 'It depends on what I already have on. Sometimes there is room straight away and sometimes there is a wait. I would rather tell you that than take you on and do it badly.' },
    { q: 'Can you take over something someone else built?', a: 'Usually, yes. Half-finished Kajabi sites and abandoned automations are a large part of what I get asked to fix. I check it first and tell you whether repairing it or rebuilding it is cheaper.' },
    { q: 'What if I only need one thing?', a: 'That is fine. You do not have to buy a whole system to get a landing page fixed.' },
    { q: "What don't you do?", a: 'Specialist SEO, complex custom software, and print or brand identity from scratch. I will tell you when something is outside my range rather than learning on your budget.' },
  ],
};

/* 13 CONTACT */
export const contact = {
  eyebrow: '12 / LET’S TALK',
  h2: "Tell me what's broken.",
  body: 'The first call is free and there is no pitch at the end of it. Bring the messy version. I would rather hear "I don’t really know what’s wrong, it just isn’t working" than a tidy brief that skips the real problem.',
  bookingNote: 'Or use the form if you would rather write.',
  /** Shown under the form only when a visitor's browser blocks scripts. */
  noScript: 'This form needs scripts, and your browser has them switched off. You can reach me here instead:',
  fields: [
    { name: 'name', label: 'Your name', type: 'text', required: true, autoComplete: 'name' },
    { name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' },
    { name: 'business', label: 'Business or website (optional)', type: 'text', required: false, autoComplete: 'organization' },
    { name: 'problem', label: "What's the main thing you want fixed?", type: 'textarea', required: true },
    { name: 'tried', label: 'What have you already tried? (optional)', type: 'textarea', required: false },
    { name: 'based', label: 'Where are you based? (optional, for the time zone)', type: 'text', required: false },
  ],
  button: 'Send it',
  messages: {
    success: "Got it. I'll come back to you within one business day.",
    sending: 'Sending',
    failed: 'That did not send. Your message is still here. Try again, or reach me directly:',
    handedOver: 'Your email app should be open with your message in it. Press send there to finish. If nothing opened, reach me directly:',
    whatsapp: 'WhatsApp',
  },
};

/* 14 FOOTER */
export const footer = {
  nav: [
    { label: 'Home', href: '/#top' },
    { label: 'About', href: '/#about' },
    { label: 'Services', href: '/#services' },
    { label: 'Work', href: '/#work' },
    { label: 'Experience', href: '/#experience' },
    { label: 'Contact', href: '/#contact' },
    { label: 'Privacy', href: '/privacy/' },
  ],
  tagline: 'Digital Marketing · Websites · Funnels · Meta Ads · Automation · Content',
  copyright: `© 2016 – ${new Date().getFullYear()} Genest Jan Ramirez. Built and maintained by me, which is rather the point.`,
};

export const nav = [
  { label: 'The problem', href: '#gap' },
  { label: 'How it works', href: '#system' },
  { label: 'Services', href: '#services' },
  { label: 'Work', href: '#work' },
  { label: 'About', href: '#about' },
  { label: 'FAQ', href: '#faq' },
  { label: 'Contact', href: '#contact' },
];

/* PAGE NOT FOUND */
export const missing = {
  title: 'Page not found',
  body: 'This address does not lead anywhere. These do:',
  links: [
    { label: 'Home page', href: '/' },
    { label: 'Services', href: '/#services' },
    { label: 'Contact', href: '/#contact' },
  ],
};

/* PRIVACY (/privacy/). Keep this true: change it in the same edit as anything
   that collects, stores or sends something about a visitor. */
export const privacy = {
  title: 'Privacy',
  description: 'What this website keeps about you, what it does not, and how to ask me to delete it.',
  eyebrow: 'LAST CHANGED 23 DECEMBER 2026',
  intro: 'Short version: this website does not follow you around. I only learn who you are if you contact me.',
  sections: [
    {
      h2: 'What this website collects',
      body: ['It sets no cookies, shows no adverts and has no visitor tracking. The fonts, pictures and film all come from this website.'],
    },
    {
      h2: 'What it saves in your browser',
      body: ['Two small notes: that you have seen the logo intro, and whether you turned the sound on. They stay on your device. Clear your browser data to remove them.'],
    },
    {
      h2: 'When you contact me',
      body: [
        '{form}',
        'If you use the form, email me or message me on WhatsApp, I use what you send to answer you and, if we work together, to do the work. I do not sell it or add you to a mailing list.',
        'I keep it for as long as I need it for that. Ask me to delete it and I will.',
      ],
    },
    {
      h2: 'Other companies involved',
      body: [
        'GitHub hosts this website and may record technical details, such as your IP address, to run it safely.',
        'Bookings happen on Calendly. WhatsApp and LinkedIn are separate websites too. When you use them, their own privacy rules apply.',
      ],
    },
    {
      h2: 'Your rights',
      body: ['You can ask what I hold about you, and ask me to correct it or delete it. Email me at the address below. If you are not happy with my answer, you can complain to the data protection office in your country.'],
    },
    {
      h2: 'My other projects',
      body: ['Some of my apps share this web address and keep their own data in your browser. This page is about the business website only.'],
    },
  ],
  /** Shown in place of {form}: the first until site.formKey is set, then the second. */
  formByEmailApp: 'The contact form writes an email in your own email app. Nothing reaches me until you press send there.',
  formByWeb3Forms: 'The contact form is delivered to my email by a service called Web3Forms. It passes on everything you type into the form.',
};

/* GRIDBOT SCAM-WATCH PAGE (/gridbot/) */
export const gridbot = {
  "meta": {
    "title": "Gridbot collapse timeline, day by day",
    "description": "A day-by-day record of the Gridbot earning app from launch on 23 Nov 2026, plus my estimate of when it stops paying, the warning signs to watch and what to do if someone you know is in it.",
    "path": "/gridbot/",
    "published": "2026-12-15",
    "modified": "2026-12-15"
  },
  "breadcrumb": {
    "home": "Home",
    "here": "Gridbot timeline"
  },
  "hero": {
    "eyebrow": "Scam watch",
    "h1": "Best guess: Gridbot stops paying around late January 2027",
    "lede": "I estimated this from Gridbot's own records, its Telegram channel and how long similar Philippine earning apps lasted. The operators choose the real date and it can come any week, so the warning signs matter more than the calendar. Checked 15 December 2026, Philippine time.",
    "stats": [
      {
        "big": "Day {n}",
        "small": "running since 23 Nov 2026",
        "dynamic": "day"
      },
      {
        "big": "8",
        "small": "domains used in 18 days"
      },
      {
        "big": "51%",
        "small": "my estimated chance it stops paying by 1 Feb"
      },
      {
        "big": "0 to 16 days",
        "small": "warning similar apps gave between failed withdrawals and the exit"
      }
    ],
    "chartNote": "Bars: my estimated chance that withdrawals stop on that day. Line: the running total. Hatched band: when the three similar apps with known dates collapsed, counted from Gridbot's start. These are my judgements from the evidence on this page, not measurements.",
    "chartLabel": "Chart of my estimated chance that Gridbot withdrawals stop on each day from 16 December 2026 to 31 March 2027, with a running total reaching 51% by 1 February, 80% by 1 March and 92% by 31 March."
  },
  "chart": {
    "running": "Running",
    "today": "Today",
    "stretch": "Most likely stretch: {first} to {last}, about {pct}% in {days} days",
    "stretchShort": "Most likely: {first} to {last}",
    "similar": "Similar apps collapsed 86 to 107 days in",
    "similarShort": [
      "Similar apps:",
      "86 to 107 days in"
    ],
    "domains": "8 domains, 23 Nov to 11 Dec",
    "domainsShort": "8 domains",
    "aprilOrLater": "{n}% April or later",
    "markers": [
      {
        "date": "2026-12-24",
        "label": "13th-month pay due 24 Dec",
        "short": "Pay due 24 Dec"
      },
      {
        "date": "2027-01-22",
        "label": "First 60-day plans end",
        "short": "60-day plans end"
      }
    ],
    "points": [
      {
        "date": "2027-02-01",
        "label": "51% by 1 Feb"
      },
      {
        "date": "2027-03-01",
        "label": "80% by 1 Mar"
      },
      {
        "date": "2027-03-31",
        "label": "92% by 31 Mar"
      }
    ],
    "tip": "{date}: {daily}% that day, {cum}% by then"
  },
  "calendar": {
    "h2": "Every day, from launch to 31 March",
    "intro": "Tap any day. Dark days have already happened; tinted days are my forecast, darker meaning more likely.",
    "legend": {
      "lower": "Lower chance",
      "higher": "Higher chance",
      "past": "Day N: already running",
      "note": "Has a note",
      "today": "Today",
      "similar": "When similar apps collapsed",
      "inside": "Inside the window when similar apps collapsed"
    },
    "monthLines": {
      "past": "Days {a} to {b}",
      "partial": "Days {a} to {b} so far. By {last}: {pct}%",
      "future": "By {last}: {pct}%"
    },
    "nochannel": "No Telegram channel yet",
    "telegram": "Telegram: {posts} posts, most viewed post {top} views",
    "chanceDay": "chance it stops on this day",
    "chanceBy": "chance it has stopped by the end of this day",
    "dayLabel": "Day {n}",
    "calLabel": "Calendar for {month}",
    "weekdays": [
      "Mon",
      "Tue",
      "Wed",
      "Thu",
      "Fri",
      "Sat",
      "Sun"
    ]
  },
  "audience": {
    "h3": "How many people saw the proof posts",
    "caption": "Views on each day's most-viewed withdrawal-proof post. 15 Dec is partial and newer posts have had less time to collect views.",
    "label": "Bar chart of views on each day's most viewed withdrawal proof post, rising from about 11,000 on 29 November to about 119,000 on 13 December."
  },
  "logSection": {
    "h2": "What happened each day so far",
    "intro": "Everything I could date from domain records, website scans, the Telegram channel, Reddit and the news, in Philippine time.",
    "before": "{n} days before launch",
    "keyDay": "Key day",
    "postsLine": "{posts} posts, top {top} views",
    "noChannel": "No channel yet",
    "dayLabel": "Day {n}"
  },
  "now": {
    "h2": "Where Gridbot is now: honeymoon, with a first wobble",
    "nowChip": "Now",
    "note": "Still strong: 12 to 17 posts a day this week, the most viewed post at 202,000 views on 14 December and 259,773 channel subscribers. Recruiters get 30% of a new member's first purchase and team rewards go up to ₱60,000. The first wobble came on 15 December: a GCash backlog paid in batches.",
    "signsH": "Warning signs I'm watching",
    "signsIntro": "In similar apps the exit came 0 to 16 days after withdrawals first failed. When these move to Seen, the end is close.",
    "routineH": "The daily routine to check",
    "routineIntro": "The channel runs like clockwork. If any of these stop, something has changed.",
    "routineCols": [
      "Time",
      "What",
      "Since"
    ]
  },
  "compare": {
    "h2": "How long similar apps lasted",
    "intro": "Days from first public sighting to collapse, for the Philippine earning apps with clear dates. Gridbot pays about ten times faster than LS KBS did, which is why my estimate sits earlier than these.",
    "caption": "{n} days. Withdrawals failed on day {m}",
    "sameDay": ", moved to a new app the same day",
    "gridbot": "Gridbot",
    "gridbotSub": "Started 23 Nov 2026",
    "gridbotCaption": "{n} days so far. Hatched: where the others ended.",
    "scale": 125,
    "note": "Only three similar apps have clear start and end dates, so treat this as a rough guide. Start dates are the first public sighting, so the real runs were probably a little longer. Two more for context: OHO Tasking (about 3.4% a day) ran at least 5 months, and CashBaka (5 to 7% a day) had delayed withdrawals within 24 days."
  },
  "method": {
    "h2": "How I made the estimate",
    "bullets": [
      [
        "The maths.",
        "Gridbot pays 25 to 40% a day for about 60 days, 15 to 24 times the deposit. To pay everyone, the money coming in would have to double about every 2.6 days. It survives only because most members leave balances in or upgrade instead of withdrawing."
      ],
      [
        "Similar apps.",
        "The three with clear dates collapsed 86 to 107 days in. Gridbot's payouts are far steeper, so I centred my estimate earlier, around late January, and left 20% for March or later."
      ],
      [
        "Plan cycle.",
        "The first members' 60-day plans finish around 22 January, when the platform would owe them their full projected payout."
      ],
      [
        "Holiday cash.",
        "13th-month pay is due by 24 December (DOLE), so new deposits should peak around Christmas. LS KBS collapsed on 18 December 2025. January is usually cash-poor, so new money tends to slow."
      ],
      [
        "Pressure.",
        "BitPinas called it a Ponzi on 15 December, security tools flag the site, and it has changed domain 8 times. Exposure usually shortens the run."
      ],
      [
        "Per day.",
        "I spread my weekly estimate smoothly across the days. The daily numbers are no more precise than the weekly ones, and nobody outside the operators can name the day. The running total is the number to use."
      ],
      [
        "What moves it.",
        "Any warning sign moving to Seen pulls the date earlier. Strong recruitment in January pushes it later."
      ]
    ],
    "helpH": "If someone you know is in it",
    "help": [
      "Only money already in GCash or Maya is real. The dashboard balance is just a number.",
      "Withdraw at least what was put in, now. Don't upgrade with payouts.",
      "If asked to pay anything to withdraw, it's over. Don't pay.",
      "Screenshot everything now: dashboard, receipts with reference numbers, recipient names, promoter messages."
    ],
    "report": {
      "before": "Report to the SEC Enforcement and Investor Protection Department (",
      "email": "epd@sec.gov.ph",
      "after": ") and the NBI Cybercrime Division."
    }
  },
  "sourcesH": "Sources",
  "telegramSource": "Gridbot PH Telegram channel, all posts 24 Nov to 15 Dec 2026",
  "disclaimer": "This is my own reading of public information as of 15 December 2026, not legal or financial advice. Nobody who promotes Gridbot is named here. All times are Philippine time.",
  "asOf": "2026-12-15",
  "start": "2026-11-23",
  "forecastStart": "2026-12-16",
  "forecastEnd": "2027-03-31",
  "daily": [
    0.67,
    0.67,
    0.67,
    0.69,
    0.73,
    0.79,
    0.88,
    0.94,
    0.98,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1.01,
    1.03,
    1.06,
    1.09,
    1.12,
    1.14,
    1.14,
    1.15,
    1.17,
    1.2,
    1.23,
    1.26,
    1.28,
    1.29,
    1.29,
    1.29,
    1.29,
    1.29,
    1.29,
    1.29,
    1.29,
    1.28,
    1.26,
    1.23,
    1.2,
    1.17,
    1.15,
    1.14,
    1.14,
    1.14,
    1.14,
    1.14,
    1.14,
    1.14,
    1.14,
    1.14,
    1.12,
    1.09,
    1.06,
    1.03,
    1.01,
    1,
    0.99,
    0.97,
    0.95,
    0.91,
    0.89,
    0.87,
    0.86,
    0.85,
    0.82,
    0.81,
    0.71,
    0.66,
    0.62,
    0.59,
    0.57,
    0.56,
    0.54,
    0.52,
    0.51,
    0.49,
    0.47,
    0.46,
    0.44,
    0.42,
    0.4,
    0.39,
    0.37,
    0.35,
    0.34,
    0.32,
    0.3,
    0.28,
    0.27,
    0.25,
    0.23,
    0.22,
    0.2,
    0.18,
    0.17,
    0.17
  ],
  "aprilOrLater": 8,
  "simWindowDays": [
    86,
    107
  ],
  "domains": [
    {
      "date": "2026-11-23",
      "time": "13:34",
      "name": "gridbotph.com"
    },
    {
      "date": "2026-11-24",
      "time": "17:08",
      "name": "gridbph.com"
    },
    {
      "date": "2026-12-04",
      "time": "13:24",
      "name": "grphbot.com"
    },
    {
      "date": "2026-12-08",
      "time": "00:22",
      "name": "grid-earn.com"
    },
    {
      "date": "2026-12-08",
      "time": "21:32",
      "name": "gr-ph.com"
    },
    {
      "date": "2026-12-09",
      "time": "01:44",
      "name": "phgr-id.com"
    },
    {
      "date": "2026-12-10",
      "time": "01:14",
      "name": "ph-gr.com"
    },
    {
      "date": "2026-12-11",
      "time": "19:34",
      "name": "griobot.com"
    }
  ],
  "proofViews": [
    [
      "2026-11-29",
      11300
    ],
    [
      "2026-11-30",
      10800
    ],
    [
      "2026-12-01",
      11300
    ],
    [
      "2026-12-02",
      11500
    ],
    [
      "2026-12-03",
      11600
    ],
    [
      "2026-12-04",
      12200
    ],
    [
      "2026-12-05",
      15400
    ],
    [
      "2026-12-06",
      15500
    ],
    [
      "2026-12-07",
      18500
    ],
    [
      "2026-12-08",
      22900
    ],
    [
      "2026-12-09",
      29900
    ],
    [
      "2026-12-10",
      51400
    ],
    [
      "2026-12-11",
      67600
    ],
    [
      "2026-12-12",
      102000
    ],
    [
      "2026-12-13",
      119000
    ],
    [
      "2026-12-14",
      116000
    ],
    [
      "2026-12-15",
      64700
    ]
  ],
  "log": [
    {
      "date": "2026-11-19",
      "posts": null,
      "top": null,
      "key": false,
      "events": [
        "A note in the site's own code carries this date: a code review comment written in Chinese. The platform was being built before its first domain existed."
      ]
    },
    {
      "date": "2026-11-23",
      "posts": null,
      "top": null,
      "key": true,
      "events": [
        "13:34: gridbotph.com registered through Dominet (HK), Alibaba Cloud's domain registrar. Day 1."
      ]
    },
    {
      "date": "2026-11-24",
      "posts": 2,
      "top": 8670,
      "key": true,
      "events": [
        "17:08: second domain, gridbph.com, registered.",
        "17:10: the \"Gridbot PH\" Telegram channel makes its first post.",
        "20:54: a \"Lucky Draw\" with prizes up to ₱3,000 is announced."
      ]
    },
    {
      "date": "2026-11-25",
      "posts": 2,
      "top": 7680,
      "key": false,
      "events": [
        "10:33: gridbotph.com first scanned by urlscan.io.",
        "15:14: first daily gift code. 19:32: first \"See you tomorrow\" post. Both have gone out every day since."
      ]
    },
    {
      "date": "2026-11-26",
      "posts": 8,
      "top": 103000,
      "key": true,
      "events": [
        "The whole pitch goes up in one morning: team rewards up to ₱60,000 (08:57), the \"Building Valuable Connections\" referral post (10:26, now 103,000 views), \"8 product levels from ₱300, 60-day product cycle\" (10:27), a scam warning (10:34) and support contacts (10:48)."
      ]
    },
    {
      "date": "2026-11-27",
      "posts": 3,
      "top": 6000,
      "key": false,
      "events": [
        "Welcome post and gift code. Quiet day."
      ]
    },
    {
      "date": "2026-11-28",
      "posts": 4,
      "top": 6460,
      "key": false,
      "events": [
        "Routine posts only."
      ]
    },
    {
      "date": "2026-11-29",
      "posts": 4,
      "top": 11300,
      "key": true,
      "events": [
        "11:20: first \"withdrawal proof\" post (11,300 views). Proof posts have gone up every day since."
      ]
    },
    {
      "date": "2026-11-30",
      "posts": 4,
      "top": 10800,
      "key": false,
      "events": [
        "Routine. Withdrawal proof at 10,800 views."
      ]
    },
    {
      "date": "2026-12-01",
      "posts": 5,
      "top": 94500,
      "key": false,
      "events": [
        "The evening \"See you all tomorrow\" post now has 94,500 views, far above the first week's posts."
      ]
    },
    {
      "date": "2026-12-02",
      "posts": 4,
      "top": 11500,
      "key": false,
      "events": [
        "Routine. Withdrawal proof at 11,500 views."
      ]
    },
    {
      "date": "2026-12-03",
      "posts": 5,
      "top": 11600,
      "key": false,
      "events": [
        "GCash outage reports, during scheduled GCash maintenance on 3 and 4 Dec. Gridbot posts as normal, with two withdrawal proofs."
      ]
    },
    {
      "date": "2026-12-04",
      "posts": 7,
      "top": 117000,
      "key": true,
      "events": [
        "13:24: third domain, grphbot.com, registered.",
        "GCash restores its app after a four-hour outage (ANC).",
        "A scam warning post reaches 117,000 views."
      ]
    },
    {
      "date": "2026-12-05",
      "posts": 10,
      "top": 197000,
      "key": true,
      "events": [
        "Biggest recruiting push so far: the \"How to top up\" tutorial (137,000 views) and the \"Team rewards\" post (197,000 views).",
        "10 posts, the most in a day so far."
      ]
    },
    {
      "date": "2026-12-06",
      "posts": 9,
      "top": 19200,
      "key": false,
      "events": [
        "gridbph.com (10:28) and grphbot.com (22:31) first scanned by urlscan.io."
      ]
    },
    {
      "date": "2026-12-07",
      "posts": 9,
      "top": 95400,
      "key": false,
      "events": [
        "13:39: \"Official security notice: beware of impersonation\".",
        "A security post reaches 95,400 views."
      ]
    },
    {
      "date": "2026-12-08",
      "posts": 12,
      "top": 26400,
      "key": true,
      "events": [
        "00:22: fourth domain, grid-earn.com, registered. First scanned at 05:18.",
        "00:29: the channel warns members about a copycat platform.",
        "15:03: first Reddit question, \"is grid-earn.com legit or scam?\" (r/ScamChecker).",
        "21:32: fifth domain, gr-ph.com, registered."
      ]
    },
    {
      "date": "2026-12-09",
      "posts": 12,
      "top": 32600,
      "key": false,
      "events": [
        "01:44: phgr-id.com registered. It sits on Cloudflare, not Alibaba Cloud, and is missing from the site's own domain list, so it may be a promoter's or a copycat's.",
        "GCash outage reports."
      ]
    },
    {
      "date": "2026-12-10",
      "posts": 14,
      "top": 51400,
      "key": true,
      "events": [
        "01:14: ph-gr.com registered.",
        "01:20: \"Is GridBot another Scam?\" on r/ScamChecker, now 189 comments.",
        "Tutorials on \"daily earnings\" and the \"earnings countdown\".",
        "20:25: the channel switches its link from gridbotph.com to ph-gr.com."
      ]
    },
    {
      "date": "2026-12-11",
      "posts": 13,
      "top": 190000,
      "key": true,
      "events": [
        "06:19: a security post reaches 190,000 views.",
        "19:34: eighth domain, griobot.com, registered. It is now the main site.",
        "23:14: a Reddit post shows Gridbot earnings being spent on Pinduoduo."
      ]
    },
    {
      "date": "2026-12-12",
      "posts": 17,
      "top": 102000,
      "key": true,
      "events": [
        "From 01:14: referral-code posts spread on Reddit.",
        "13:11: \"Here we go again\" on r/inthephilippines.",
        "15:24: griobot.com first scanned (45 scans since).",
        "16:28: \"Can't log in? Here's what to do\", with support hours of 9 AM to 9 PM.",
        "17 posts, the busiest day. A withdrawal proof passes 100,000 views for the first time."
      ]
    },
    {
      "date": "2026-12-13",
      "posts": 14,
      "top": 130000,
      "key": false,
      "events": [
        "01:58: \"Gridbot: Do not invest blindly\" on r/cagayandeoro.",
        "A security reminder reaches 130,000 views. Withdrawal proofs at 105,000 and 119,000."
      ]
    },
    {
      "date": "2026-12-14",
      "posts": 15,
      "top": 202000,
      "key": true,
      "events": [
        "04:48: recruiting post on r/CryptoTradingBot.",
        "10:00: a security reminder reaches 202,000 views, the channel's most viewed post.",
        "Withdrawal proofs at 106,000 and 116,000."
      ]
    },
    {
      "date": "2026-12-15",
      "posts": 12,
      "top": 73500,
      "key": true,
      "events": [
        "02:43: a separate sign-up page, likely a promoter's, offering \"Invite code + ₱50 bonus\" is first scanned.",
        "04:36: \"BellRoy PH\", a newer app with the same model, is asked about on r/ScamChecker.",
        "10:00: BitPinas publishes \"No Pretense, Pure Ponzi\".",
        "10:27: \"GCash intermittent issues, use PayMaya\". GCash really was down that morning.",
        "12:27: \"GCash withdrawals restored\". A \"large backlog\" will be paid \"in batches\", and the group chat is closed until 2 to 3 PM.",
        "12:37: the channel's link switches to grid-earn.com.",
        "14:21: \"Gridbot/Griobot\" on r/negosyo.",
        "15:18: a promo on r/dailyChismisPh pushes Gridbot (₱300 for ₱75 a day, ₱90 per recruit) next to Bellroy PH (₱114 a day)."
      ]
    }
  ],
  "postsNote": "Telegram counts are posts with text, in Philippine time, counted up to 3 PM on 15 Dec. Views are as of 15 Dec, so older posts have had longer to collect them.",
  "notes": {
    "2026-12-16": "First day of the forecast.",
    "2026-12-17": "Checkpoint: if withdrawals are still paid \"in batches\" today while GCash works normally, payment trouble moves to Seen.",
    "2026-12-18": "One year since LS KBS moved its members to AUX (18 Dec 2025).",
    "2026-12-24": "Deadline for 13th-month pay (DOLE). New deposits are likely near their peak around now.",
    "2027-01-22": "The first members' 60-day plans finish: the platform owes them their full projected payout. Highest daily estimate.",
    "2027-02-01": "About 51% by the end of this day.",
    "2027-02-17": "Start of the window when similar apps collapsed: ACDD Advertising lasted 86 days, and today is 86 days after Gridbot's launch.",
    "2027-03-01": "About 80% by the end of this day.",
    "2027-03-10": "End of that window: LS KBS lasted 107 days, and today is 107 days after Gridbot's launch.",
    "2027-03-31": "About 92% by the end of this day. The other 8% is April or later."
  },
  "holidays": {
    "2026-12-24": "Christmas Eve",
    "2026-12-25": "Christmas Day",
    "2026-12-30": "Rizal Day",
    "2026-12-31": "New Year's Eve",
    "2027-01-01": "New Year's Day"
  },
  "holidayNote": "Holidays are a common excuse for \"delayed\" withdrawals. Wisdom / Opensto AI blamed a bank holiday just before it collapsed.",
  "routine": [
    [
      "About 10 AM",
      "\"Building Valuable Connections\" referral post",
      "most days since 26 Nov"
    ],
    [
      "Through the day",
      "Withdrawal proof posts, 3 or 4 a day lately",
      "every day since 29 Nov"
    ],
    [
      "About 3 PM",
      "Daily gift code",
      "every day since 25 Nov"
    ],
    [
      "About 5 PM",
      "\"See you tomorrow\" sign-off",
      "every day since 25 Nov"
    ],
    [
      "9 AM to 9 PM",
      "Support hours",
      "since 12 Dec"
    ]
  ],
  "signs": [
    {
      "name": "Payment channel trouble",
      "status": "watch",
      "label": "Watch",
      "text": "15 Dec, 10:27: \"GCash intermittent issues, use PayMaya\". GCash really was down that morning, so the notice looks genuine. 12:27: withdrawals \"restored\", a \"large backlog\" paid \"in batches\", group chat closed for a few hours. LS KBS also paid in batches before it froze. If batches or delays continue after 17 Dec while GCash works normally, this becomes Seen."
    },
    {
      "name": "Promoters push a newer app",
      "status": "watch",
      "label": "Watch",
      "text": "15 Dec: Gridbot promoters started posting Bellroy PH, a newer app with the same model, next to Gridbot. When recruiters move to the next app, new money into the old one usually slows."
    },
    {
      "name": "Withdrawals \"pending\"",
      "status": "unc",
      "label": "Unconfirmed",
      "text": "Undated posts say \"withdrawal pending\" and \"mag close na ang Gridbot\". Others still post successful withdrawals every day, including 15 Dec."
    },
    {
      "name": "Leaders tell their teams to cash out",
      "status": "unc",
      "label": "Unconfirmed",
      "text": "Undated Instagram captions tell downlines to withdraw and empty linked e-wallets."
    },
    {
      "name": "The daily routine breaks",
      "status": "",
      "label": "Not seen",
      "text": "Gift code at about 3 PM and \"See you tomorrow\" at about 5 PM every day since 25 Nov. A missed day, comments switched off or a renamed channel matters."
    },
    {
      "name": "New withdrawal rules",
      "status": "",
      "label": "Not seen",
      "text": "Higher minimum, set withdrawal days, or \"invite people to withdraw\". LS KBS added this in its final weeks."
    },
    {
      "name": "Pay to withdraw",
      "status": "",
      "label": "Not seen",
      "text": "A \"tax\", \"verification fee\" or \"unlock fee\". Similar schemes charged 12 to 25%. Never pay it."
    },
    {
      "name": "\"Upgrade\" or move to a new app, token or platform",
      "status": "",
      "label": "Not seen",
      "text": "Balances moved somewhere new with an activation fee. LS KBS and ACDD Advertising both did this."
    },
    {
      "name": "Site, app and Telegram go dark",
      "status": "",
      "label": "Not seen",
      "text": "The end. Usually without warning."
    }
  ],
  "stages": [
    [
      "Honeymoon",
      "Fast payouts, screenshots everywhere, 8 tiers, daily gift codes",
      true
    ],
    [
      "Push for bigger money",
      "Holiday promos, \"2x\" offers, last-chance upgrades",
      false
    ],
    [
      "Friction",
      "Pending withdrawals, new limits, invite to withdraw",
      false
    ],
    [
      "Squeeze",
      "Pay a fee, tax or \"upgrade\" to unlock your money",
      false
    ],
    [
      "Exit",
      "Site, app and Telegram go dark",
      false
    ]
  ],
  "comparison": [
    {
      "name": "Wisdom / Opensto AI",
      "sub": "Jun to Sep 2025, \"2x in 24 hours\" promos near the end",
      "failedDay": 93,
      "endDay": 94
    },
    {
      "name": "LS KBS",
      "sub": "Sep to Dec 2025, about 2.2% a day",
      "failedDay": 91,
      "endDay": 107
    },
    {
      "name": "ACDD Advertising",
      "sub": "May to Aug 2026, task app",
      "failedDay": 86,
      "endDay": 86
    }
  ],
  "sources": [
    {
      "title": "BitPinas: No Pretense, Pure Ponzi (15 Dec 2026)",
      "href": "https://bitpinas.com/feature/gridbot-scam/"
    },
    {
      "title": "Gridbot PH Telegram channel, all posts 24 Nov to 15 Dec 2026",
      "href": null
    },
    {
      "title": "Domain registration records, .com registry",
      "href": "https://rdap.verisign.com/com/v1/domain/griobot.com"
    },
    {
      "title": "urlscan.io scans of pages titled Gridbot",
      "href": "https://urlscan.io/search/#page.title%3A%22Gridbot%22"
    },
    {
      "title": "DesignTaxi: Is GCash down? 3 Dec 2026",
      "href": "https://community.designtaxi.com/topic/50683-is-gcash-down-december-3-2026/"
    },
    {
      "title": "ANC: GCash restores app after 4-hour outage (4 Dec 2026)",
      "href": "https://www.youtube.com/watch?v=RhsFMuHad68"
    },
    {
      "title": "DesignTaxi: Is GCash down? 9 Dec 2026",
      "href": "https://community.designtaxi.com/topic/52003-is-gcash-down-december-9-2026/"
    },
    {
      "title": "DesignTaxi: Is GCash down? 15 Dec 2026",
      "href": "https://community.designtaxi.com/topic/53045-is-gcash-down-december-15-2026/"
    },
    {
      "title": "Reddit r/ScamChecker: is grid-earn.com legit or scam? (8 Dec)",
      "href": "https://www.reddit.com/r/ScamChecker/comments/1yfqxdw/"
    },
    {
      "title": "Reddit r/ScamChecker: Is GridBot another Scam? (10 Dec)",
      "href": "https://www.reddit.com/r/ScamChecker/comments/1ygvg5w/"
    },
    {
      "title": "Reddit r/inthephilippines: Here we go again (12 Dec)",
      "href": "https://www.reddit.com/r/inthephilippines/comments/1yivzfp/"
    },
    {
      "title": "Reddit r/cagayandeoro: Gridbot: Do not invest blindly (13 Dec)",
      "href": "https://www.reddit.com/r/cagayandeoro/comments/1yj9nuc/"
    },
    {
      "title": "Reddit r/ScamChecker: BellRoy PH (15 Dec)",
      "href": "https://www.reddit.com/r/ScamChecker/comments/1ykxgwb/"
    },
    {
      "title": "Reddit r/negosyo: Gridbot/Griobot (15 Dec)",
      "href": "https://www.reddit.com/r/negosyo/comments/1yl9gvb/"
    },
    {
      "title": "BitPinas: LS KBS withdrawals frozen",
      "href": "https://bitpinas.com/feature/ls-kbs-scam-ph/"
    },
    {
      "title": "BitPinas: LS KBS exit to AUX (18 Dec 2025)",
      "href": "https://bitpinas.com/feature/ls-kbs-collapse-exit-aux/"
    },
    {
      "title": "Reddit r/Bacolod: early LS KBS sighting (Sep 2025)",
      "href": "https://www.reddit.com/r/Bacolod/comments/1n6zpci/"
    },
    {
      "title": "Reddit r/beermoneyph: early Wisdom / Opensto AI sighting (Jun 2025)",
      "href": "https://www.reddit.com/r/beermoneyph/comments/1l0fvcy/"
    },
    {
      "title": "Reddit r/ScammersPH: Wisdom / Opensto AI collapse (Sep 2025)",
      "href": "https://www.reddit.com/r/ScammersPH/comments/1mlz3ek/"
    },
    {
      "title": "Reddit r/ScammersPH: ACDD Advertising (May 2026)",
      "href": "https://www.reddit.com/r/ScammersPH/comments/1tcsy2q/"
    },
    {
      "title": "Reddit r/Antiscamph: ACDD Advertising withdrawal tax and new app (Aug 2026)",
      "href": "https://www.reddit.com/r/Antiscamph/comments/1vizjr7/"
    },
    {
      "title": "BitPinas: BG Wealth collapse and 12% withdrawal tax (May 2026)",
      "href": "https://bitpinas.com/regulation/bg-wealth-collapses/"
    },
    {
      "title": "DOLE: 13th-month pay FAQ",
      "href": "https://bwc.dole.gov.ph/wp-content/uploads/2024/06/FAQS-ON-13TH-MONTH-PAY.pdf"
    }
  ]
} as const;
