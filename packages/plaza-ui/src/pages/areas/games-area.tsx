import { useSearchParams } from "react-router";
import { PageHeader } from "../../components/ui/page-header";
import { useFeatures } from "../../hooks/use-features";
import { Moved } from "../../route-guards";
import { GamesPage } from "../games/games-page";
import { NotFoundPage } from "../not-found-page";

/** Games: the daily games and the Daily SAP on one page. */
export function GamesArea() {
  const features = useFeatures();
  const [params] = useSearchParams();
  if (!features.isOn("games") && !features.isOn("sap-lab")) return <NotFoundPage />;
  // The SAP Lab was a tab here until 2.48.
  if (params.get("tab") === "sap-lab" && features.isOn("sap-lab")) return <Moved to="/sap-lab/daily" />;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Games" />
      <GamesPage />
    </div>
  );
}
