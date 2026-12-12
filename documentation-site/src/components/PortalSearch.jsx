import React from 'react';
import SearchBar from '@theme/SearchBar';

export default function PortalSearch({ className }) {
  return (
    <div className={className} role="search" aria-label="Search documentation">
      <SearchBar />
    </div>
  );
}
