import { PictureBox } from "@/components/PictureBox";
import { PhotoAlbum } from "@/components/PhotoAlbum";
import { PlacesMap } from "@/components/PlacesMap";
import { RelationshipWeb } from "@/components/RelationshipWeb";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Campaign } from "@/lib/types";

interface Props {
  campaign: Campaign;
  locked: boolean;
  onChange: (change: (c: Campaign) => Campaign) => void;
  onClose: () => void;
}

const TABS = [
  ["album", "Photo album"],
  ["box", "My pictures"],
  ["map", "Map"],
  ["people", "Relationships"],
] as const;

/** Where every reply can be found on the page. */
export const messageAnchor = (id: string) => `message-${id}`;

/** What the player has seen of the world: painted scenes, places and people. Also their own pictures for the story. */
export function WorldBook({ campaign, locked, onChange, onClose }: Props) {
  const goTo = (messageId: string) => {
    onClose();
    // After the window has closed and given back the focus.
    setTimeout(() => document.getElementById(messageAnchor(messageId))?.scrollIntoView({ block: "start" }), 80);
  };
  const page = "mt-0 min-h-0 flex-1";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[94dvh] w-[96vw] max-w-[96rem] flex-col p-4 sm:p-6">
        <DialogTitle className="sr-only">Album, map and people</DialogTitle>
        <DialogDescription className="sr-only">Painted scenes, your own pictures, places you have been and people you know.</DialogDescription>
        <Tabs defaultValue="album" className="flex min-h-0 flex-1 flex-col gap-4">
          <TabsList className="h-auto max-w-[calc(100%-2rem)] flex-wrap justify-start self-start bg-transparent p-0">
            {TABS.map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="rounded-none border-b-2 border-transparent px-3 py-2 font-serif text-lg font-normal data-[state=active]:border-gold-soft data-[state=active]:bg-transparent data-[state=active]:text-gold-soft data-[state=active]:shadow-none sm:px-4 sm:text-xl"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="album" className={page}>
            <PhotoAlbum campaign={campaign} onChange={onChange} onGoTo={goTo} />
          </TabsContent>
          <TabsContent value="box" className={page}>
            <PictureBox campaign={campaign} onChange={onChange} onGoTo={goTo} />
          </TabsContent>
          <TabsContent value="map" className={page}>
            <PlacesMap campaign={campaign} onGoTo={goTo} />
          </TabsContent>
          <TabsContent value="people" className={page}>
            <RelationshipWeb campaign={campaign} locked={locked} onChange={onChange} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
