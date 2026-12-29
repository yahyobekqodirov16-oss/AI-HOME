import type { ProjectInput } from '../../shared/domain.js';

/** Line drawing of a shower or a bathtub. */
export function WetPicture({ kind }: { kind: ProjectInput['wet'] }) {
  return (
    <svg className="wet" viewBox="0 0 120 90" aria-hidden="true">
      {kind === 'dush' ? (
        <>
          <path d="M28 82V12h42v10" />
          <path className="fill" d="M54 22h32l6 9H48z" />
          <path d="M56 41v7M70 41v7M84 41v7M56 57v7M70 57v7M84 57v7" />
          <path d="M20 82h80" />
        </>
      ) : (
        <>
          <path className="fill" d="M14 46h92v8c0 14-9 22-22 22H36c-13 0-22-8-22-22z" />
          <path d="M8 46h104M34 76v7M86 76v7M28 46V20c0-9 14-9 14 0v3M36 24h12" />
        </>
      )}
    </svg>
  );
}
