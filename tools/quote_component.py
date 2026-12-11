"""Premium two-step quote component for Brilliant Beacon Services.
Writes the new quote section into index.html, contact.html and the 6 service pages.
Run on the device inside the repo folder."""
import re, html, os, sys

os.chdir(os.path.expanduser('~/mnt/brilliant-beacon-services'))

ICONS = {
    'Home Maintenance': '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    'Cleaning': '<path d="M11 3l1.8 4.2L17 9l-4.2 1.8L11 15l-1.8-4.2L5 9l4.2-1.8z"/><path d="M18.5 14.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/>',
    'Wardrobe Repair & Assembly': '<rect x="4.5" y="3" width="15" height="18" rx="1"/><path d="M12 3v18M10 10.5v2.5M14 10.5v2.5"/>',
    'Painting': '<rect x="3.5" y="3.5" width="13" height="5" rx="1"/><path d="M16.5 6h3.5v5.5h-8V15"/><rect x="10.5" y="15" width="3" height="6" rx=".8"/>',
    'Decoration': '<rect x="4" y="7" width="16" height="13" rx="1"/><path d="M9 7l3-3 3 3M7 17l3.5-4 2.5 3 1.5-1.5L17 17"/>',
    'Outdoor & Garden Maintenance': '<path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15"/><path d="M5 19l7-7"/>',
    'Multiple Services': '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    'Other / Not Sure': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.4M12 17h.01"/>',
}
LABELS = {'Other / Not Sure': 'Not sure yet', 'Outdoor & Garden Maintenance': 'Outdoor &amp; Garden', 'Wardrobe Repair & Assembly': 'Wardrobe Repair &amp; Assembly'}
CUSTOMER = [('Homeowner', 'Homeowner'), ('Landlord', 'Landlord'), ('Property manager', 'Property manager'), ('Estate agent', 'Estate agent'), ('Other', 'Other')]
CONTACT = [('Email', 'Email'), ('Phone', 'Phone'), ('', 'No preference')]
TICK = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'


def svg(inner):
    return f'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{inner}</svg>'


def tiles(preselect):
    out = []
    for i, (value, icon) in enumerate(ICONS.items()):
        label = LABELS.get(value, html.escape(value))
        checked = ' checked' if value == preselect else ''
        out.append(f'<label class="pb-tile"><input type="radio" name="service" value="{html.escape(value)}"{checked}>'
                   f'<span class="pb-tile-box">{svg(icon)}<span class="pb-tile-text">{label}</span></span></label>')
    return '\n              '.join(out)


def pills(name, items, default=None):
    out = []
    for value, label in items:
        checked = ' checked' if value == default else ''
        out.append(f'<label class="pb-pill"><input type="radio" name="{name}" value="{html.escape(value)}"{checked}><span>{label}</span></label>')
    return ''.join(out)


def component(title='Let&#39;s Take Care of Your Property', lead="Tell us about the job and we'll reply with a clear, free quote. No obligation.", preselect=None):
    return f'''  <section class="pb-section pb-quote pb-on-dark" id="quote" aria-labelledby="quote-title">
    <div class="pb-wrap pb-quote-inner">
      <div class="pb-quote-copy">
        <span class="pb-eyebrow">Free Quotation</span>
        <h2 class="pb-h2" id="quote-title">{title}</h2>
        <p class="pb-lead">{lead}</p>
        <ul class="pb-quote-points">
          <li>{TICK}<span>Free, no-obligation quotes</span></li>
          <li>{TICK}<span>A clear price before any work starts</span></li>
          <li>{TICK}<span>Send photos for a more accurate quote</span></li>
          <li>{TICK}<span>Registered UK company &middot; ICO registered</span></li>
        </ul>
        <div class="pb-quote-call">
          <span class="pb-quote-call-label">Prefer to talk?</span>
          <a class="pb-big" href="tel:+447448139783">+44 7448 139783</a>
          <a href="mailto:info@brilliantbeaconservices.co.uk">info@brilliantbeaconservices.co.uk</a>
          <span>Monday &ndash; Saturday, 7am &ndash; 9pm</span>
        </div>
      </div>

      <div class="pb-quote-card">
        <div class="pb-quote-card-head" id="quote-card-head">
          <div>
            <h3 class="pb-quote-card-title">Get your free quote</h3>
            <p class="pb-quote-card-sub">Takes about 2 minutes</p>
          </div>
          <ol class="pb-progress" aria-label="Form progress">
            <li class="is-active" data-progress="1"><span class="pb-progress-num">1</span><span>The job</span></li>
            <li data-progress="2"><span class="pb-progress-num">2</span><span>Your details</span></li>
          </ol>
        </div>

        <form class="pb-form pb-quote-form" id="contact-form" novalidate>
          <div class="pb-honeypot" aria-hidden="true">
            <label for="company-website">Leave this field empty</label>
            <input type="text" id="company-website" name="company-website" tabindex="-1" autocomplete="off">
          </div>

          <fieldset class="pb-step" data-step="1">
            <legend class="visually-hidden">Step 1 of 2: about the job</legend>
            <div class="form-field pb-full" id="field-service">
              <span class="pb-label" id="service-label">What do you need help with? <span aria-hidden="true">*</span></span>
              <div class="pb-tiles" role="radiogroup" aria-labelledby="service-label" aria-required="true">
              {tiles(preselect)}
              </div>
              <p class="error-message">Please choose a service.</p>
            </div>
            <div class="form-field pb-full" id="field-message">
              <label for="message">Tell us about the job <span aria-hidden="true">*</span></label>
              <textarea id="message" name="message" rows="4" maxlength="5000" required aria-required="true" aria-describedby="message-hint" placeholder="For example: repaint the hallway and stairs, walls and woodwork."></textarea>
              <span class="hint" id="message-hint">A few lines is plenty: what needs doing, roughly how big, and any timing.</span>
              <p class="error-message">Please describe the work you need.</p>
            </div>
            <div class="form-field" id="field-postcode">
              <label for="postcode">Property postcode <span aria-hidden="true">*</span></label>
              <input type="text" id="postcode" name="postcode" autocomplete="postal-code" autocapitalize="characters" maxlength="10" required aria-required="true" placeholder="e.g. EC1V 2NX">
              <p class="error-message">Please enter a valid UK postcode.</p>
            </div>
            <div class="form-field pb-full" id="field-photos">
              <span class="pb-label">Photos <span class="pb-optional">(optional, up to 5)</span></span>
              <label class="pb-dropzone" for="photos">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M21 17l-5-5-6 6M12 2v6M9 5l3-3 3 3"/></svg>
                <span><strong>Add photos of the job</strong><span class="pb-dropzone-sub">Photos help us quote accurately</span></span>
              </label>
              <input class="pb-file-input" type="file" id="photos" name="photos" accept="image/*" multiple>
              <ul class="pb-thumbs" id="photo-list" aria-live="polite"></ul>
              <p class="error-message" id="photos-error">Please choose up to 5 photos.</p>
            </div>
            <div class="pb-step-actions">
              <button type="button" class="pb-btn pb-btn-navy pb-next" data-next>Continue to your details <span aria-hidden="true">&rarr;</span></button>
            </div>
          </fieldset>

          <fieldset class="pb-step" data-step="2">
            <legend class="visually-hidden">Step 2 of 2: your details</legend>
            <div class="form-field" id="field-name">
              <label for="name">Full name <span aria-hidden="true">*</span></label>
              <input type="text" id="name" name="name" autocomplete="name" required aria-required="true">
              <p class="error-message">Please enter your name.</p>
            </div>
            <div class="form-field" id="field-email">
              <label for="email">Email <span aria-hidden="true">*</span></label>
              <input type="email" id="email" name="email" autocomplete="email" inputmode="email" required aria-required="true">
              <p class="error-message">Please enter a valid email address.</p>
            </div>
            <div class="form-field pb-full">
              <label for="telephone">Telephone <span class="pb-optional">(optional)</span></label>
              <input type="tel" id="telephone" name="telephone" autocomplete="tel" inputmode="tel">
            </div>
            <div class="form-field pb-full">
              <span class="pb-label" id="customer-label">I am a&hellip; <span class="pb-optional">(optional)</span></span>
              <div class="pb-pills" role="radiogroup" aria-labelledby="customer-label">{pills('customerType', CUSTOMER)}</div>
            </div>
            <div class="form-field pb-full">
              <span class="pb-label" id="contact-pref-label">How should we contact you?</span>
              <div class="pb-pills" role="radiogroup" aria-labelledby="contact-pref-label">{pills('preferredContact', CONTACT, default='')}</div>
            </div>
            <p class="pb-privacy">We use your details only to respond to your enquiry and prepare your quote. See our <a href="/privacy">Privacy Policy</a>.</p>
            <div class="form-status" id="form-status" role="status" aria-live="polite" hidden></div>
            <div class="pb-step-actions">
              <button type="button" class="pb-btn-back" data-back><span aria-hidden="true">&larr;</span> Back</button>
              <button type="submit" class="pb-btn pb-btn-gold" id="contact-submit"><span class="pb-btn-label">Request My Free Quote</span><span class="pb-spinner" aria-hidden="true"></span></button>
            </div>
          </fieldset>
        </form>

        <div class="pb-quote-success" id="quote-success" tabindex="-1" hidden>
          <div class="pb-success-icon">{TICK}</div>
          <h3>Thank you<span data-success-name></span>!</h3>
          <p>We&rsquo;ve received your request for <strong data-success-service>a free quote</strong>. A copy of the details is with our team now.</p>
          <h4>What happens next</h4>
          <ol class="pb-next-steps">
            <li><span>1</span>We review your details and any photos you sent.</li>
            <li><span>2</span>We get in touch to talk through the job.</li>
            <li><span>3</span>You receive a clear, written quote: free and with no obligation.</li>
          </ol>
          <div class="pb-success-actions">
            <a class="pb-btn pb-btn-navy" href="/#projects">See our recent work</a>
            <button type="button" class="pb-btn-back" data-restart>Send another request</button>
          </div>
        </div>
      </div>
    </div>
  </section>
'''


def replace_section(path, new):
    s = open(path, encoding='utf-8').read()
    a = s.index('  <section class="pb-section pb-quote pb-on-dark" id="quote"')
    b = s.index('</section>', a) + len('</section>\n')
    s = s[:a] + new + s[b:]
    open(path, 'w', encoding='utf-8', newline='\n').write(s)


SERVICE_PAGES = {
    'home-maintenance.html': 'Home Maintenance',
    'cleaning.html': 'Cleaning',
    'wardrobe-repair-assembly.html': 'Wardrobe Repair & Assembly',
    'painting.html': 'Painting',
    'decoration.html': 'Decoration',
    'outdoor-garden-maintenance.html': 'Outdoor & Garden Maintenance',
}

if __name__ == '__main__':
    replace_section('index.html', component())
    for f, svc in SERVICE_PAGES.items():
        s = open(f, encoding='utf-8').read()
        m = re.search(r'<h2 class="pb-h2" id="quote-title">([^<]*)</h2>', s)
        title = m.group(1) if m else f'Get a Free Quote for {html.escape(svc)}'
        replace_section(f, component(title=title, lead="Tell us about the job and we'll reply with a clear, free quote. No obligation.", preselect=svc))
    # contact page: replace the old two-column form + aside with the new section
    c = open('contact.html', encoding='utf-8').read()
    a = c.index('      <div class="grid grid-2 u-items-start u-gap-8">')
    b = c.index('</aside>', a); b = c.index('</div>', b) + len('</div>\n')
    c = c[:a] + c[b:]
    end = c.index('</main>')
    sec_end = c.rindex('</section>', 0, end) + len('</section>\n')
    c = c[:sec_end] + '\n' + component(title='Request Your Free Quote', lead="Tell us about the job and we'll reply with a clear, free quote. No obligation.") + c[sec_end:]
    open('contact.html', 'w', encoding='utf-8', newline='\n').write(c)
    print('done')
