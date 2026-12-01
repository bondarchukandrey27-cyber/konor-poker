"use client";

import { useState } from "react";
import {
  PLAYER_COUNTS,
  POSITION_LABELS,
  positionsFor,
  type Position,
} from "@/lib/positions";
import type { TrainerSetup } from "@/lib/trainer";
import {
  FORMAT_LABELS,
  FORMATS,
  hasOpenSizeChoice,
  OPEN_SIZES,
  RANGE_TYPE_LABELS,
  rangeTypeOptions,
  stackOptions,
  type Format,
  type RangeType,
} from "@/lib/scenarios";
import { Segmented } from "./Segmented";
import { useLanguage } from '@/lib/i18n';

interface Props {
  setup: TrainerSetup;
  onChange: (patch: Partial<TrainerSetup>) => void;
  /** Full hands are fixed to one chart set; only the seat can be chosen. */
  seatOnly?: boolean;
}

export function TrainerSetupPanel({ setup, onChange, seatOnly }: Props) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(true);
  const stacks = stackOptions(setup.format);

  return (
    <div className="card" style={{ padding: 0 }}>
      <button
        type="button"
        className="setup-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="setup-toggle__left">{t('Game setup')}</span>
        <span aria-hidden>{open ? "︿" : "﹀"}</span>
      </button>

      {open && (
        <div className="setup-body">
          {seatOnly && (
            <p className="editor__help">
              {t('Full hands are generated from the Cash 100bb PTO charts at a 6-max table.')}
            </p>
          )}
          {!seatOnly && (
            <div className="subcard">
              <div className="field">
                <div className="field__label">{t('Format')}</div>
                <Segmented<Format>
                  ariaLabel={t('Format')}
                  options={FORMATS.map((f) => ({
                    value: f,
                    label: t(FORMAT_LABELS[f]),
                  }))}
                  value={setup.format}
                  onChange={(format) => onChange({ format })}
                />
              </div>
            </div>
          )}
          {!seatOnly && (
            <div className="subcard">
              <div className="field">
                <div className="field__label">{t('Players')}</div>
                <Segmented<number>
                  ariaLabel={t('Players')}
                  options={PLAYER_COUNTS.map((p) => ({
                    value: p,
                    label: String(p),
                  }))}
                  value={setup.players}
                  onChange={(players) =>
                    onChange({ players: players as TrainerSetup["players"] })
                  }
                />
              </div>
            </div>
          )}
          <div className="subcard">
            <div className="field">
              <div className="field__label">{t('Your seat')}</div>
              <Segmented<Position | "random">
                ariaLabel={t('Your seat')}
                options={[
                  { value: "random", label: t('Random') },
                  ...positionsFor(setup.players).map((p) => ({
                    value: p,
                    label: POSITION_LABELS[p],
                  })),
                ]}
                value={setup.seat ?? "random"}
                onChange={(seat) =>
                  onChange({ seat: seat === "random" ? undefined : seat })
                }
              />
            </div>
          </div>
          {!seatOnly && stacks.length > 1 && (
            <div className="subcard">
              <div className="field">
                <div className="field__label">{t('Stack')}</div>
                <Segmented<number>
                  ariaLabel={t('Stack')}
                  options={stacks.map((s) => ({ value: s, label: `${s} bb` }))}
                  value={setup.stack}
                  onChange={(stack) =>
                    onChange({ stack: stack as TrainerSetup["stack"] })
                  }
                />
              </div>
            </div>
          )}
          {!seatOnly && (
            <div className="subcard">
              <div className="field">
                <div className="field__label">
                  {t('Range Type')}
                  <span
                    className="info"
                    title={t('PTO charts play one action per hand, so every question has a single right answer. Mixed charts grade a less frequent action as partially correct.')}
                  >
                    i
                  </span>
                </div>
                <Segmented<RangeType>
                  ariaLabel={t('Range type')}
                  options={rangeTypeOptions(setup.format).map((t) => ({
                    value: t,
                    label: RANGE_TYPE_LABELS[t],
                  }))}
                  value={setup.rangeType}
                  onChange={(rangeType) => onChange({ rangeType })}
                />
              </div>
            </div>
          )}
          {!seatOnly && hasOpenSizeChoice(setup) && (
            <div className="subcard">
              <div className="field">
                <div className="field__label">{t('Open size')}</div>
                <Segmented<number>
                  ariaLabel={t('Open size')}
                  options={OPEN_SIZES.map((s) => ({
                    value: s,
                    label: `${s} bb`,
                  }))}
                  value={setup.openSize}
                  onChange={(openSize) =>
                    onChange({ openSize: openSize as TrainerSetup["openSize"] })
                  }
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

