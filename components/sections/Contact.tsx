import { contact, cta, site } from '@/lib/content';
import Section from './Section';
import Eyebrow from '@/components/ui/Eyebrow';
import Reveal from '@/components/ui/Reveal';
import MagneticButton from '@/components/ui/MagneticButton';
import ContactForm from './ContactForm';

const link = 'inline-flex min-h-11 items-center break-all text-body text-paper hover:text-signal';

export default function Contact() {
  return (
    <Section id="contact" alt>
      <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <Reveal><Eyebrow>{contact.eyebrow}</Eyebrow></Reveal>
          <Reveal delay={0.05}>
            <h2 className="font-display text-h2 font-bold text-paper">{contact.h2}</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-prose text-body text-muted">{contact.body}</p>
          </Reveal>

          {/* Booking is the single conversion goal (BRIEF 2.4), so it leads
              here; the form stays for people not ready to pick a time. */}
          <Reveal delay={0.12}>
            <div className="mt-10">
              <MagneticButton href={site.booking} external>{cta.button}</MagneticButton>
              <p className="mono-label mt-3 text-muted">{contact.bookingNote}</p>
            </div>
          </Reveal>

          <Reveal delay={0.15}>
            <dl className="mt-12 space-y-3 border-t border-line pt-8">
              <div>
                <dt className="mono-label text-current">WhatsApp</dt>
                {site.whatsappLink ? (
                  <dd>
                    <a href={site.whatsappLink} target="_blank" rel="noopener noreferrer" className={link}>
                      {site.whatsapp}<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </dd>
                ) : <dd className="py-2 text-body text-paper">{site.whatsapp}</dd>}
              </div>
              <div>
                <dt className="mono-label text-current">Email</dt>
                <dd><a href={`mailto:${site.email}`} className={link}>{site.email}</a></dd>
              </div>
              <div>
                <dt className="mono-label text-current">Elsewhere</dt>
                <dd>
                  <a href={site.linkedin} target="_blank" rel="noopener noreferrer" className={link}>
                    LinkedIn<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </dd>
              </div>
              <div>
                <dt className="mono-label text-current">Based in</dt>
                <dd className="py-2 text-body text-paper">{site.location}</dd>
              </div>
            </dl>
          </Reveal>
        </div>

        <Reveal delay={0.1}>
          <div className="glass p-6 sm:p-8">
            <ContactForm
              fields={contact.fields}
              button={contact.button}
              messages={contact.messages}
              accessKey={site.formKey}
              email={site.email}
              whatsappLink={site.whatsappLink}
            />
            <noscript>
              <p className="mt-5 text-sm leading-relaxed text-signal">
                {contact.noScript}{' '}
                <a href={`mailto:${site.email}`} className="underline underline-offset-4">{site.email}</a>
              </p>
            </noscript>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
