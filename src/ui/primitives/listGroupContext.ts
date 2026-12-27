import { createContext, useContext } from 'react';

/**
 * True inside a grouped list surface (ListSection, ListGroupItem). Rows there
 * own their side padding, so their pressed highlight reaches the surface's
 * edges; elsewhere (e.g. inside a Card) the container pads them.
 */
const ListGroupContext = createContext(false);

export const ListGroupProvider = ListGroupContext.Provider;

export function useInListGroup(): boolean {
  return useContext(ListGroupContext);
}
