import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';

export function CollectionsPage() {
  const { data } = useQuery<{ categories: Array<{ id: string; name: string; slug: string; description: string; imageUrl: string; productCount: number }> }>({
    queryKey: ['collections-categories'],
    queryFn: () => apiFetch('/catalogue/categories'),
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs uppercase tracking-[0.2em] text-terracotta">Curated Edits</p>
        <h1 className="mt-1 font-serif text-4xl font-medium sm:text-5xl">ROOPROOM Collections</h1>
        <p className="mt-2 text-sm text-espresso/75">
          Explore signature categories crafted for effortless mornings, festive celebrations, and thoughtful gifting.
        </p>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {data?.categories.map((cat) => (
          <Link
            key={cat.id}
            to={`/shop?category=${cat.slug}`}
            className="group overflow-hidden rounded-3xl border border-espresso/10 bg-white shadow-card transition hover:-translate-y-1"
          >
            <img src={cat.imageUrl || '/images/placeholder.svg'} alt={cat.name} className="aspect-[4/3] w-full object-cover" />
            <div className="p-6">
              <p className="text-xs uppercase tracking-[0.16em] text-terracotta">{cat.productCount} Pieces</p>
              <h2 className="mt-1 font-serif text-3xl font-medium group-hover:text-terracotta">{cat.name}</h2>
              <p className="mt-2 text-sm text-espresso/75">{cat.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function OurStoryPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <p className="text-xs uppercase tracking-[0.2em] text-terracotta">Brand Philosophy</p>
      <h1 className="mt-2 font-serif text-5xl font-medium leading-tight">Make Room for Style.</h1>
      <p className="mt-4 text-lg text-espresso/80">
        ROOPROOM is an aesthetic women's accessories boutique bridging timeless Indian textile heritage with calm, modern everyday styling.
      </p>

      <div className="mt-8 overflow-hidden rounded-3xl border border-espresso/10 shadow-soft">
        <img src="/images/story-rooproom.jpg" alt="ROOPROOM Craft Flat Lay" className="aspect-[16/9] w-full object-cover" />
      </div>

      <div className="mt-10 grid gap-8 sm:grid-cols-3">
        <div className="rounded-2xl border border-espresso/10 bg-white/80 p-6">
          <h3 className="font-serif text-2xl font-medium">Rooted in Warmth</h3>
          <p className="mt-2 text-sm text-espresso/75">
            Our palette draws from sandstone, raw silk, dusty rose petals, and heirloom champagne brass.
          </p>
        </div>
        <div className="rounded-2xl border border-espresso/10 bg-white/80 p-6">
          <h3 className="font-serif text-2xl font-medium">Gentle Construction</h3>
          <p className="mt-2 text-sm text-espresso/75">
            Anti-snag acetate teeth, cushioned padded headbands, and mulberry satin that protects delicate strands.
          </p>
        </div>
        <div className="rounded-2xl border border-espresso/10 bg-white/80 p-6">
          <h3 className="font-serif text-2xl font-medium">Made to Personalise</h3>
          <p className="mt-2 text-sm text-espresso/75">
            From single bespoke bridesmaid matches to curated gift boxes, every detail feels thoughtfully yours.
          </p>
        </div>
      </div>
    </div>
  );
}

export function PolicyPage() {
  const { type } = useParams();
  const titles: Record<string, { title: string; body: string[] }> = {
    shipping: {
      title: 'Shipping Policy',
      body: [
        'Orders are dispatched from our Jaipur studio within 24–48 business hours.',
        'Complimentary Pan-India shipping applies automatically on orders above ₹799; a flat ₹69 shipping fee applies below ₹799.',
        'Customisation requests have bespoke delivery timelines confirmed in your studio quotation.',
      ],
    },
    returns: {
      title: 'Return & Refund Policy',
      body: [
        'Unused, unworn accessories in original packaging may be requested for return within 7 days of delivery.',
        'Personalised or made-to-order custom pieces are eligible for return only in case of transit damage or manufacturing defect.',
        'Approved refunds are processed back to the original payment method within 5–7 business days.',
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      body: [
        'ROOPROOM collects only the contact, shipping, and account details needed to fulfil your orders and custom requests.',
        'Payment card details are never stored on ROOPROOM servers. Transactions are verified via signed gateway webhooks.',
        'Optional marketing analytics scripts load only when you grant consent.',
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      body: [
        'All prices are listed in INR inclusive of applicable GST.',
        'Initial catalogue entries marked as Sample Data are placeholder merchandising items for store setup.',
      ],
    },
    contact: {
      title: 'Contact ROOPROOM',
      body: [
        'Studio Email: care@rooproom.com',
        'Studio Hours: Monday – Saturday, 10:00 AM – 6:30 PM IST',
        'Jaipur Studio & Fulfilment Hub, C-Scheme, Jaipur 302001',
      ],
    },
  };

  const entry = titles[type || 'contact'] || titles.contact;

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <p className="text-xs uppercase tracking-[0.2em] text-terracotta">ROOPROOM Policies</p>
      <h1 className="mt-2 font-serif text-4xl font-medium">{entry.title}</h1>
      <div className="mt-6 space-y-4 rounded-3xl border border-espresso/10 bg-white/85 p-8 text-sm leading-relaxed text-espresso/80">
        {entry.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
    </div>
  );
}
