"use client";

// The series-finale recap pop-up (top 3 + cash prize preview) is switched
// off for now. This component still accepts the same props so the pages
// that use it keep working, but it renders nothing.
//
// To bring the pop-up back later, restore it from git history:
//   git log --oneline -- app/components/SeriesChampionshipModal.tsx
// and check out the older version of this file.

type TopPlayer = {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  series_points: number;
};

type SeriesChampionshipModalProps = {
  eventId: string;
  seriesName: string;
  season: number;
  topThree: TopPlayer[];
};

export default function SeriesChampionshipModal(
  props: SeriesChampionshipModalProps
) {
  void props;
  return null;
}