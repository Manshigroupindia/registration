import { SiteSettings } from '../types';
import { BRAND_ASSETS, EVENT_DETAILS } from '../assets/constants';

export const INITIAL_SITE_SETTINGS: SiteSettings = {
  eventName: EVENT_DETAILS.name,
  eventTagline: 'A Celebration of Beauty, Talent, Fashion & Creativity',
  presentedBy: EVENT_DETAILS.presentedBy,
  eventDate: EVENT_DETAILS.date,
  eventTime: EVENT_DETAILS.time,
  eventLocation: EVENT_DETAILS.location,
  organizers: {
    devenJha: {
      name: 'Deven Jha',
      title: 'Event Organizer & Producer',
      bio: 'Founder of Deven Jha Productions and media strategist. Dedicated to bringing uncompromised production standards to Indian runway fashion and emerging actors.',
      photoUrl: BRAND_ASSETS.organizerDeven,
      verified: true,
    },
    rituJha: {
      name: 'Ritu Jha',
      title: 'Event Organizer & Curator',
      bio: 'Visionary behind the pageant\'s artistic ethos and talent empowerment modules. Advocating for authentic celebration of women and multifaceted artists.',
      photoUrl: BRAND_ASSETS.organizerRitu,
      verified: true,
    },
  },
  celebrityGuest: {
    name: 'Jividha Sharma',
    title: 'Bollywood Actress',
    bio: 'The grand coronation of Iconic Creation Of God will be privileged by the distinguished presence of Bollywood actress Jividha Sharma. As our esteemed Guest of Honour, she will officiate the grand trophy handovers and crown this year’s sovereigns.',
    quote: 'Delhi NCR is a reservoir of authentic talent and untamed passion. Iconic Creation Of God creates a royal gateway for artists to shine under true national spotlight.',
    photoUrl: BRAND_ASSETS.celebrityJivitha,
  },
  contactEmail: 'eventregistration@jantalive.in',
  contactPhone: '+91 8750505355',
  contactAddress: 'City Palace Banquet Hall, Delhi',
  socialHandles: {
    instagramJantaLive: 'https://instagram.com/jantalivenews',
    instagramDevenJha: 'https://instagram.com/devenjhaproductions',
    facebook: 'https://facebook.com/iconiccreationofgod',
    youtube: 'https://youtube.com/@jantalivenews',
  },
  partnerWebsites: {
    jantaLiveNews: 'https://jantalivenews.com',
    devenJhaProductions: 'https://devenjhaproductions.com',
  },
  filmProject: {
    title: 'Devi And Diva',
    production: 'Deven Jha Productions',
    description: 'Deven Jha Productions announces an exclusive casting prospect through the Iconic Creation Of God pageant. Standout contestants and exceptional makeup artists participating in this edition may be scouted for roles and makeup artistry in the upcoming cinematic short film ‘Devi And Diva’.',
    bannerUrl: BRAND_ASSETS.deviAndDiva,
  },
};
