import { ImageResponse } from 'next/og';
import { fetchForImageGeneration } from '@/lib/server-fetch';
import {
    CardShell,
    Glow,
    GlassFrame,
    frameSize,
    Divider,
    Footer,
    FooterText,
    FallbackCard,
    getLogoDataUri,
    getCardFonts,
    CARD_WIDTH,
    CARD_HEIGHT,
    CARD_CACHE_HEADERS,
    CARD_FALLBACK_CACHE_HEADERS,
    colors,
} from '@/lib/share-cards/shell';

// Square, matching Organisation.logo's actual shape (the create-organisation upload UI
// explicitly asks for "1:1 square" and every other display of this field treats it as one).
// Sized large (0.92 of content width), matching Project's frame — see that route for why.
const LOGO_FRAME = frameSize(0.92, 1);

export const runtime = 'nodejs';

interface OrganisationCardData {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
    banner: string | null;
}

function getOrganisation(slug: string) {
    return fetchForImageGeneration<OrganisationCardData>(`/organisations/${slug}/`);
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const [org, logoSrc, fonts] = await Promise.all([getOrganisation(slug), getLogoDataUri(), getCardFonts()]);

    if (!org) {
        return new ImageResponse(
            <FallbackCard logoSrc={logoSrc} message="This organisation isn't available" />,
            { width: CARD_WIDTH, height: CARD_HEIGHT, fonts, headers: CARD_FALLBACK_CACHE_HEADERS }
        );
    }

    return new ImageResponse(
        (
            <CardShell>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, position: 'relative' }}>
                    {/* position:relative scopes Glow to just this frame — not the whole content
                        column — so it can't bleed past the frame onto the title below it. */}
                    <div style={{ display: 'flex', position: 'relative' }}>
                        <Glow size={650} />
                        {/* Same square glass frame as the Project card — deliberately not circular,
                            so Project and Organisation read as siblings in the same family. */}
                        <GlassFrame width={LOGO_FRAME.width} height={LOGO_FRAME.height}>
                            {org.logo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={org.logo} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                                <div style={{ display: 'flex', width: '100%', height: '100%', background: colors.glassFill }} />
                            )}
                        </GlassFrame>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            marginTop: 48,
                            fontSize: 68,
                            fontWeight: 700,
                            letterSpacing: -1,
                            color: colors.text,
                            textAlign: 'center',
                            maxWidth: '88%',
                        }}
                    >
                        {org.name}
                    </div>
                </div>

                <Divider />
                <Footer logoSrc={logoSrc} left={<FooterText primary="Organisation in Gamelogd" color={colors.muted} />} />
            </CardShell>
        ),
        { width: CARD_WIDTH, height: CARD_HEIGHT, fonts, headers: CARD_CACHE_HEADERS }
    );
}
